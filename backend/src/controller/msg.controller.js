import User from "../models/user.model.js";
import Msg from "../models/msg.model.js";
import { pineconeIndex } from "../lib/pinecone.js";
import { YoutubeTranscript } from "youtube-transcript";
import YTDlpWrapImport from "yt-dlp-wrap";
import { exec } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import fsSync from "fs";
import crypto from "crypto";
import { llm } from "../lib/llm.js";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import path from "path";

const YTDlpWrap = YTDlpWrapImport.default;

const ytDlp = new YTDlpWrap();

const TEMP_DIR = process.env.TEMP_DIR || "C:/temp-rag";

const execAsync = promisify(exec);

const waitForFile = async (filePath, timeout = 60000) => {
    const start = Date.now();

    while (true) {
        if (fsSync.existsSync(filePath)) {
            return true;
        }

        if (Date.now() - start > timeout) {
            throw new Error("File not created in time: " + filePath);
        }

        await new Promise(r => setTimeout(r, 100));
    }
};

async function getYouTubeTranscript(url){
    try {
        const transcript = await YoutubeTranscript.fetchTranscript(url);
        return transcript.map(item => item.text).join(" ");
    } catch (error) {
        console.error("Error fetching YouTube transcript for " , url, " falling back to Whisper:");
        return transcribeWithWisper(url);
    }
}

async function transcribeWithWisper(url) {
  const id = crypto.randomUUID();

  const outputTemplate = `${TEMP_DIR}/${id}.%(ext)s`;
  const wavPath = `${TEMP_DIR}/${id}.wav`;

  try {
    const { stdout } = await execAsync(
      `yt-dlp "${url}" --no-playlist -o "${outputTemplate}" --print after_move:filepath`
    );

    const videoPath = stdout
      .trim()
      .split("\n")
      .pop()
      .trim()
      .replace(/\\/g, "/");

    await waitForFile(videoPath);

    await execAsync(
      `ffmpeg -i "${videoPath}" -ar 16000 -ac 1 "${wavPath}" -y`
    );

    const { stdout: output, stderr } = await execAsync(
        `python -X utf8 -m whisper "${wavPath}" --model base --output_dir "${TEMP_DIR}" --output_format txt`
    );

    // console.log("stdout:", output);
    // console.log("stderr:", stderr);

    const base = path.basename(wavPath, ".wav");
    const txtPath = `${TEMP_DIR}/${base}.txt`;

    if (!fsSync.existsSync(txtPath)) {
        throw new Error("Whisper output missing: " + txtPath);
    }

    const transcript = await fs.readFile(txtPath, "utf8");


    // find actual output file
    const files = await fs.readdir(TEMP_DIR);

    const txtFile = files.find(f =>
        f.endsWith(".txt") && f.includes(path.basename(wavPath, ".wav"))
    );

    // console.log("Whisper output file:", txtFile);
    // console.log(files)

    // if (!txtFile) {
    //     throw new Error("Whisper output not found");
    // }

    // const transcript = await fs.readFile(
    //     `${TEMP_DIR}/${txtFile}`,
    //     "utf8"
    // );

    await fs.unlink(videoPath);

    return transcript;
  } catch (error) {
    console.error("Error transcribing with Whisper:", error);
    throw error;
  } finally {
    await Promise.allSettled([
      fs.unlink(wavPath),
      fs.unlink(wavPath.replace(".wav", ".txt")),
    ]);
  }
}

function chunkText(text, size = 180, overlap = 30) {
    const words = text.split(/\s+/);
    const chunks = [];

    let i = 0;

    while (i < words.length) {
        const chunk = words.slice(i, i + size).join(" ");
        chunks.push(chunk);
        i += (size - overlap);
    }

    return chunks;
}


function getNamespace(url) {
    return crypto
        .createHash("sha256")
        .update(url)
        .digest("hex");
}

async function storeVideoTranscript({
    videoId,
    transcript,
    metadata,
    namespace
}) {
    const chunks = chunkText(transcript);

    const vectors = [];

    for (let i = 0; i < chunks.length; i++) {
        const text = chunks[i];
        vectors.push({
            id: `${videoId}-chunk-${i}`,
            text: text,
            videoId: videoId,
            chunkIndex: i,
            title: metadata?.title || "null",
            description: metadata?.description || "null",
            like_count: metadata?.like_count || "null",
            view_count: metadata?.view_count || "null",
            comment_count: metadata?.comment_count || "null",
            duration: metadata?.duration || "null",
            creator: metadata?.channel || "null",
            followers: metadata?.channel_follower_count || "null",
            uploadDate: metadata?.upload_date || "null",
            fps: metadata?.fps || "null",
            width: metadata?.width || "null",
            height: metadata?.height || "null",
            quality: metadata?.quality || "null",
            actualText: text

        })
    }

    await pineconeIndex.namespace(namespace).upsertRecords({
        records: vectors
    })

    
}


async function namespaceExists(namespace) {
    const stats = await pineconeIndex.describeIndexStats();
    return namespace in (stats.namespaces || {});
}


export const sendLinks = async (req, res, next) => {
    try { 
        const { user } = req;

        const { videolinkA, videolinkB } = req.body;

        if(!videolinkA || !videolinkB){
            return res.status(400).json({message: "Both video links are required"});
        }

        const isYoutube = (url) =>
            url.includes("youtube.com") ||
            url.includes("youtu.be");

        const isInstagram = (url) =>
            url.includes("instagram.com");

        const videoAType = isYoutube(videolinkA) ? "youtube" : isInstagram(videolinkA) ? "instagram" : null;
        const videoBType = isYoutube(videolinkB) ? "youtube" : isInstagram(videolinkB) ? "instagram" : null;

        if (!videoAType || !videoBType) {
            return res.status(400).json({ message: "Invalid video links. Only YouTube and Instagram links are supported." });
        }

        const namespaceA = getNamespace(videolinkA);
        const namespaceB = getNamespace(videolinkB);

        const [existsA, existsB] = await Promise.all([
            namespaceExists(namespaceA),
            namespaceExists(namespaceB)
        ]);

        const [transcriptA, transcriptB, metadataA, metadataB] = await Promise.all([
            existsA ? null : (videoAType === "youtube" ? getYouTubeTranscript(videolinkA) : transcribeWithWisper(videolinkA)),
            existsB ? null : (videoBType === "youtube" ? getYouTubeTranscript(videolinkB) : transcribeWithWisper(videolinkB)),
            existsA ? null : Promise.race([
                ytDlp.getVideoInfo(videolinkA, { args: ["--no-playlist", "--quiet", "--skip-download"] }),
                new Promise(r => setTimeout(() => r(null), 10000))
            ]),
            existsB ? null : Promise.race([
                ytDlp.getVideoInfo(videolinkB, { args: ["--no-playlist", "--quiet", "--skip-download"] }),
                new Promise(r => setTimeout(() => r(null), 10000))
            ])
        ]);

        // console.log("Transcript A:", transcriptA);
        // console.log("Transcript B:", transcriptB);
        // console.log("Metadata A:", metadataA);
        // console.log("Metadata B:", metadataB);


        if (transcriptA && !existsA) {
            const namespaceA = getNamespace(videolinkA);
            await storeVideoTranscript({
                videoId: `videoA-${Date.now()}`,
                transcript: transcriptA,
                metadata: metadataA,
                namespace: namespaceA
            });

        }

        if (transcriptB && !existsB) {
            const namespaceB = getNamespace(videolinkB);
            await storeVideoTranscript({
                videoId: `videoB-${Date.now()}`,
                transcript: transcriptB,
                metadata: metadataB,
                namespace: namespaceB
            });

        }

        const newMessage = await Msg.create({
            userId: user._id,
            content: `User submitted links:\nVideo A: ${videolinkA}\nVideo B: ${videolinkB}`,
            isAI: false,
            isVideo: true,
            metadata: {
                videoA: {
                    type: videoAType,
                    title: metadataA?.title || "N/A",
                    description: metadataA?.description || "N/A",
                    like_count: metadataA?.like_count || "N/A",
                    view_count: metadataA?.view_count || "N/A",
                    comment_count: metadataA?.comment_count || "N/A",
                    creator: metadataA?.channel || "N/A",
                    creator_followers: metadataA?.channel_follower_count || "N/A",
                    duration: metadataA?.duration || "N/A",
                },
                videoB:{
                    type: videoBType,
                    title: metadataB?.title || "N/A",
                    description: metadataB?.description || "N/A",
                    like_count: metadataB?.like_count || "N/A",
                    view_count: metadataB?.view_count || "N/A",
                    comment_count: metadataB?.comment_count || "N/A",
                    creator: metadataB?.channel || "N/A",
                    creator_followers: metadataB?.channel_follower_count || "N/A",
                    duration: metadataB?.duration || "N/A"
                }
            }
        })
        

        return res.status(200).json({
            newMessage
        });
    } catch (error) {
        next(error);
    }
}

async function searchVideo(namespace, query, label) {
  if (!namespace) return [];

  const result = await pineconeIndex.namespace(namespace).searchRecords({
    query: { topK: 5, inputs: { text: query } },
  });

  return (result?.result?.hits || []).map((hit) => ({
    ...hit,
    scopeLabel: label,
  }));
}

export const sendMsg = async (req, res) => {
  try {
    const { user } = req;
    const { content, videoA, videoB, videoKey } = req.body;

    if (!content) {
      return res.status(400).json({ message: "Message required" });
    }

    const compareMode = !videoKey;

    const namespaceA = videoA ? getNamespace(videoA) : null;
    const namespaceB = videoB ? getNamespace(videoB) : null;

    /* -------------------- fetch context -------------------- */

    let matches = [];

    if (compareMode) {
      const [a, b] = await Promise.all([
        searchVideo(namespaceA, content, "Video A"),
        searchVideo(namespaceB, content, "Video B"),
      ]);

      matches = [...a, ...b];
    } else {
      const ns = videoKey === "videoA" ? namespaceA : namespaceB;
      const label = videoKey === "videoA" ? "Video A" : "Video B";

      matches = await searchVideo(ns, content, label);
    }

    const context = matches
      .map((doc) => `
SOURCE: ${doc._id}
VIDEO: ${doc.fields?.videoId}
CHUNK: ${doc.fields?.chunkIndex}
TITLE: ${doc.fields?.title}
VIEWS: ${doc.fields?.view_count}
LIKES: ${doc.fields?.like_count}
COMMENTS: ${doc.fields?.comment_count}
CREATOR: ${doc.fields?.creator}
TEXT: ${doc.fields?.actualText}
`)
      .join("\n\n");

    /* -------------------- FIXED PROMPT (NO {likes} BUG) -------------------- */

    const prompt = ChatPromptTemplate.fromMessages([
        [
            "system",
            `
        You are a strict social media analysis engine.

        RULES (must follow exactly):
        - Use ONLY the provided context.
        - If any field (likes, views, comments, followers, duration, etc.) is missing, null, "N/A", or "null", explicitly say: "data not available".
        - Do NOT guess, infer, or approximate missing values.
        - Do NOT assume numbers exist if not present in context.
        - Do NOT create or hallucinate metrics.
        - Do NOT praise, criticize, or judge videos in any way if you dont have data ( like images or visuals or sounds).
        - Do NOT describe visuals since you do not have access to actual video content.
        - Treat all values as raw text from context only.
        - Use the text of the video chunks to address the video or just video a or b dont mention the unique id chunk or source id.
        - If comparing two videos, compare ONLY available numeric fields and the transcript if similar videos.
        - If both fields numeric and transcript is missing in either video, exclude it from comparison.
        - During comparison first priority is numeric if not then fallback to transcript
        - If engagement cannot be computed due to missing values, say: "engagement cannot be calculated due to missing data".

        COMPARISON RULES:
        - If comparing two videos, compare ONLY available numeric fields and the transcript if similar videos.
        - If a field is missing in either video, exclude it from comparison.
        - If engagement cannot be computed due to missing values, say: "engagement cannot be calculated due to missing data".

        ENGAGEMENT FORMULA (ONLY if all values exist):
        engagement = (likes + comments) / views * 100

        IMPORTANT:
        - likes, views, comments, followers are STRING VALUES FROM CONTEXT, NOT VARIABLES.
        - Never treat words like "likes" or "views" as variables or code.
        - Never use programming-style evaluation.

        OUTPUT STYLE:
        - Be concise.
        - Use bullet points if helpful.
        - Always cite source IDs like [videoA-chunk-0].

        Context:
        {context}
            `,
        ],
        ["human", "{question}"],
        ]);

    const chain = prompt.pipe(llm);

    /* -------------------- SSE SETUP -------------------- */

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let finalText = "";

    const stream = await chain.stream({
      context,
      question: content,
    });

    for await (const chunk of stream) {
      const token =
        typeof chunk.content === "string"
          ? chunk.content
          : Array.isArray(chunk.content)
          ? chunk.content.map((x) => x.text || "").join("")
          : "";

      finalText += token;

      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();

    /* -------------------- DB WRITE (AFTER STREAM) -------------------- */

    await Msg.create({
      userId: user._id,
      content,
      isAI: false,
    });

    await Msg.create({
      userId: user._id,
      content: finalText,
      isAI: true,
    });
  } catch (err) {
    console.error("STREAM ERROR:", err);

    // IMPORTANT: SSE safe error handling
    if (res.headersSent) {
      res.write(
        `data: ${JSON.stringify({ error: "stream_failed" })}\n\n`
      );
      return res.end();
    }

    return res.status(500).json({ message: "Stream failed" });
  }
};

export const getMessages = async (req, res, next) => {
    try {
        const { user } = req

        const pastMessages = await Msg.find({
            userId: user._id
        }).sort({ createdAt: -1 })
        
        pastMessages.reverse()

        return res.status(200).json({ msg : pastMessages})
    } catch (error) {
        next(error)
    }
}