import { useEffect, useRef, useState } from "react";
import { LogOut, Send, User, Link2, Plus, X } from "lucide-react";
import { api } from "../api";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";


export default function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [content, setContent] = useState("");

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [showSetup, setShowSetup] = useState(false);
  const [activeVideoKey, setActiveVideoKey] = useState(null); // null | "videoA" | "videoB"

  const [videoA, setVideoA] = useState(() => localStorage.getItem("videoA") || "");
  const [videoB, setVideoB] = useState(() => localStorage.getItem("videoB") || "");

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    loadMessages();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const loadMessages = async () => {
    try {
      const res = await api.get("/messages/get-messages");
      setMessages(res.data.msg || []);
    } catch (err) {
      console.log(err);
    }
  };

  const logout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  const openNewVideos = () => {
    setShowSetup(true);
  };

  const closeSetup = () => {
    setShowSetup(false);
  };

  const submitLinks = async () => {
    if (!videoA.trim() || !videoB.trim()) {
      alert("Both video links required");
      return;
    }

    try {
      setIsAnalyzing(true);

      await api.post("/messages/send-links", {
        videolinkA: videoA.trim(),
        videolinkB: videoB.trim(),
      });

      localStorage.setItem("videoA", videoA.trim());
      localStorage.setItem("videoB", videoB.trim());

      setActiveVideoKey(null);
      await loadMessages();
      setShowSetup(false);
    } catch (err) {
      alert(err?.response?.data?.message || "Failed to process videos");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const askAboutVideo = (videoKey) => {
    setActiveVideoKey(videoKey);
    setShowSetup(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const sendMessage = async (e) => {
    e.preventDefault();

    const question = content.trim();
    if (!question) return;

    const userMessage = {
      _id: Date.now(),
      content: question,
      isAI: false,
    };

    const aiId = crypto.randomUUID();

    setMessages((prev) => [
      ...prev,
      userMessage,
      {
        _id: aiId,
        content: "",
        isAI: true,
      },
    ]);

    setContent("");
    setIsSending(true);

    try {
      const response = await fetch(`http://localhost:5000/api/messages/send-msg`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: question,
          videoA: localStorage.getItem("videoA"),
          videoB: localStorage.getItem("videoB"),
          videoKey: activeVideoKey, // null means compare both
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Streaming request failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let aiText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const event of events) {
          const line = event
            .split("\n")
            .find((l) => l.startsWith("data:"));

          if (!line) continue;

          const raw = line.replace(/^data:\s*/, "");
          if (!raw) continue;

          let json;
          try {
            json = JSON.parse(raw);
          } catch {
            continue;
          }

          if (json.token) {
            aiText += json.token;

            setMessages((prev) =>
              prev.map((msg) =>
                msg._id === aiId
                  ? { ...msg, content: aiText }
                  : msg
              )
            );
          }
        }
      }
    } catch (err) {
      console.log(err);
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id === aiId
            ? {
                ...msg,
                content: "Something broke while streaming the answer.",
              }
            : msg
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  const hasAnalysis = messages.some((m) => m.isVideo);

  return (
    <div className="h-screen bg-zinc-950 flex flex-col text-white">
      <header className="h-16 border-b border-zinc-800 bg-zinc-900/95 backdrop-blur flex items-center justify-between px-4 md:px-6 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-white text-black flex items-center justify-center font-black">
            C
          </div>
          <div>
            <h1 className="text-white font-bold text-lg leading-tight">
              Creator RAG
            </h1>
            <p className="text-zinc-400 text-xs">
              Compare videos and ask scoped questions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={openNewVideos}
            className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-white px-4 py-2 rounded-xl border border-zinc-700"
          >
            <Plus size={16} />
            New videos
          </button>

          <button
            onClick={logout}
            className="flex items-center gap-2 text-zinc-300 hover:text-white px-3 py-2 rounded-xl hover:bg-zinc-800"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {!hasAnalysis && !showSetup && (
            <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center">
              <div className="w-full max-w-2xl">
                <div className="text-center mb-10">
                  <h2 className="text-4xl md:text-5xl font-black text-white mb-3">
                    Creator RAG
                  </h2>
                  <p className="text-zinc-400">
                    Compare YouTube and Instagram videos with retrieval based answers.
                  </p>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl">
                  <div className="space-y-4">
                    <input
                      value={videoA}
                      onChange={(e) => setVideoA(e.target.value)}
                      placeholder="Video A URL"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white outline-none focus:border-zinc-500"
                    />

                    <input
                      value={videoB}
                      onChange={(e) => setVideoB(e.target.value)}
                      placeholder="Video B URL"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white outline-none focus:border-zinc-500"
                    />

                    <button
                      onClick={submitLinks}
                      disabled={isAnalyzing}
                      className="w-full bg-white text-black py-3 rounded-xl font-semibold hover:opacity-90 disabled:opacity-60"
                    >
                      {isAnalyzing ? "Processing Videos..." : "Analyze Videos"}
                    </button>
                  </div>

                  <div className="mt-8 flex flex-wrap gap-2">
                    {["YouTube", "Instagram", "Pinecone", "LangChain"].map((label) => (
                      <div
                        key={label}
                        className="bg-zinc-800 px-3 py-2 rounded-full text-sm text-zinc-400"
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {hasAnalysis && (
            <>
              <div className="bg-gradient-to-r from-zinc-900 to-zinc-800 border border-zinc-700 rounded-3xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Link2 size={16} />
                  <span className="font-semibold text-white">Current Analysis</span>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="text-zinc-300">
                    Video A:
                    <a
                      href={localStorage.getItem("videoA") || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-blue-400 break-all"
                    >
                      {localStorage.getItem("videoA") || "N/A"}
                    </a>
                  </div>

                  <div className="text-zinc-300">
                    Video B:
                    <a
                      href={localStorage.getItem("videoB") || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-blue-400 break-all"
                    >
                      {localStorage.getItem("videoB") || "N/A"}
                    </a>
                  </div>
                </div>
              </div>

              {messages.map((msg) => (
                <div key={msg._id}>
                  {msg.isVideo ? (
                    <VideoComparisonCard
                      metadata={msg.metadata}
                      onAskAboutVideo={askAboutVideo}
                    />
                  ) : (
                    <MessageBubble msg={msg} />
                  )}
                </div>
              ))}

              {isSending && (
                <div className="flex justify-start">
                  <div className="bg-zinc-800 border border-zinc-700 px-4 py-3 rounded-2xl text-zinc-300 animate-pulse">
                    Thinking...
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </>
          )}
        </div>
      </div>

      {hasAnalysis && (
        <div className="max-w-5xl mx-auto w-full px-4 pb-3 flex gap-2 flex-wrap">
          {[
            "Why did Video A perform better?",
            "Compare the hooks",
            "Compare engagement rates",
            "Suggest improvements for Video B",
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => setContent(prompt)}
              className="bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-full text-sm border border-zinc-700"
            >
              {prompt}
            </button>
          ))}

          {activeVideoKey && (
            <div className="bg-blue-500/15 text-blue-300 border border-blue-500/30 px-3 py-2 rounded-full text-sm flex items-center gap-2">
              Scoped to {activeVideoKey === "videoA" ? "Video A" : "Video B"}
              <button
                type="button"
                onClick={() => setActiveVideoKey(null)}
                className="hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {hasAnalysis && (
        <form className="border-t border-zinc-800 p-4 bg-zinc-950/95" onSubmit={sendMessage}>
          <div className="max-w-5xl mx-auto flex gap-3 items-center">
            <div className="flex-1">
              <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {activeVideoKey
                    ? `Asking about ${activeVideoKey === "videoA" ? "Video A" : "Video B"}`
                    : "Comparing both videos"}
                </span>
                {activeVideoKey && (
                  <button
                    type="button"
                    onClick={() => setActiveVideoKey(null)}
                    className="hover:text-white"
                  >
                    Clear scope
                  </button>
                )}
              </div>

              <input
                ref={inputRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  activeVideoKey
                    ? `Ask about ${activeVideoKey === "videoA" ? "Video A" : "Video B"}...`
                    : "Ask about the videos..."
                }
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-white outline-none focus:border-zinc-500"
              />
            </div>

            <button
              disabled={isSending}
              className="bg-white text-black px-5 py-3 rounded-xl disabled:opacity-60 flex items-center gap-2"
              title="Send"
            >
              <Send size={18} />
              Send
            </button>
          </div>
        </form>
      )}

      {showSetup && (
        <SetupModal
          videoA={videoA}
          setVideoA={setVideoA}
          videoB={videoB}
          setVideoB={setVideoB}
          onClose={closeSetup}
          onSubmit={submitLinks}
          loading={isAnalyzing}
        />
      )}
    </div>
  );
}

function SetupModal({
  videoA,
  setVideoA,
  videoB,
  setVideoB,
  onClose,
  onSubmit,
  loading,
}) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-6 md:p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-white">New video analysis</h2>
            <p className="text-zinc-400 text-sm mt-1">
              Replace the current links and run a new comparison.
            </p>
          </div>

          <button
            onClick={onClose}
            className="h-10 w-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <input
            value={videoA}
            onChange={(e) => setVideoA(e.target.value)}
            placeholder="Video A URL"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white outline-none focus:border-zinc-500"
          />

          <input
            value={videoB}
            onChange={(e) => setVideoB(e.target.value)}
            placeholder="Video B URL"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white outline-none focus:border-zinc-500"
          />

          <div className="flex gap-3">
            <button
              onClick={onSubmit}
              disabled={loading}
              className="flex-1 bg-white text-black py-3 rounded-xl font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {loading ? "Processing..." : "Analyze Videos"}
            </button>

            <button
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ msg }) {
  return (
    <div className={`flex ${msg.isAI ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[85%] px-5 py-4 rounded-3xl shadow-lg border ${
          msg.isAI
            ? "bg-zinc-800 text-white border-zinc-700"
            : "bg-white text-black border-white"
        }`}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => (
              <p className="whitespace-pre-wrap leading-7">{children}</p>
            ),
            code: ({ children }) => (
              <code className="bg-zinc-900 text-green-400 px-1 py-0.5 rounded">
                {children}
              </code>
            ),
          }}
        >
          {msg.content}
        </ReactMarkdown>
      </div>
    </div>
  );
}

function VideoComparisonCard({ metadata, onAskAboutVideo }) {
  const videoA = metadata?.videoA || {};
  const videoB = metadata?.videoB || {};

  const engagementA = calcEngagement(videoA);
  const engagementB = calcEngagement(videoB);

  const winnerOfFollowersIsVideoA =
    Number(videoA.creator_followers || 0) > Number(videoB.creator_followers || 0);

  const winnerOfViewsIsVideoA =
    Number(videoA.view_count || 0) > Number(videoB.view_count || 0);

  const winnerOfLikesIsVideoA =
    Number(videoA.like_count || 0) > Number(videoB.like_count || 0);

  const winnerOfCommentsIsVideoA =
    Number(videoA.comment_count || 0) > Number(videoB.comment_count || 0);

  const winnerOfEngagementIsVideoA = Number(engagementA) > Number(engagementB);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 text-white shadow-xl">
      <div className="flex items-center gap-2 mb-5">
        <User size={18} />
        <span className="font-medium">Video Analysis Session</span>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <VideoCard
          title="Video A"
          video={videoA}
          videoKey="videoA"
          winner={{
            winnerOfFollowersIsVideoA,
            winnerOfViewsIsVideoA,
            winnerOfLikesIsVideoA,
            winnerOfCommentsIsVideoA,
            winnerOfEngagementIsVideoA,
          }}
          engagement={engagementA}
          onAskAboutVideo={onAskAboutVideo}
        />

        <VideoCard
          title="Video B"
          video={videoB}
          videoKey="videoB"
          winner={{
            winnerOfFollowersIsVideoA: !winnerOfFollowersIsVideoA,
            winnerOfViewsIsVideoA: !winnerOfViewsIsVideoA,
            winnerOfLikesIsVideoA: !winnerOfLikesIsVideoA,
            winnerOfCommentsIsVideoA: !winnerOfCommentsIsVideoA,
            winnerOfEngagementIsVideoA: !winnerOfEngagementIsVideoA,
          }}
          engagement={engagementB}
          onAskAboutVideo={onAskAboutVideo}
        />
      </div>
    </div>
  );
}

function VideoCard({ title, video, videoKey, engagement, winner, onAskAboutVideo }) {
  const creator = video?.creator || "N/A";
  const videoTitle = video?.title || "N/A";
  const followers = video?.creator_followers || "N/A";
  const views = video?.view_count || "N/A";
  const likes = video?.like_count || "N/A";
  const comments = video?.comment_count || "N/A";
  const duration = video?.duration || "N/A";

  return (
    <div className="bg-zinc-950 rounded-2xl p-5 border border-zinc-800">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="font-bold text-lg">{title}</h3>

        <button
          type="button"
          onClick={() => onAskAboutVideo(videoKey)}
          className="text-xs md:text-sm bg-zinc-800 hover:bg-zinc-700 px-3 py-2 rounded-full border border-zinc-700"
        >
          Ask question about this
        </button>
      </div>

      <p className="font-medium mb-2 text-white break-words">{videoTitle}</p>

      <div className="space-y-1 text-zinc-400 text-sm">
        <p className="break-words">Creator: {creator}</p>
        <p className={winner.winnerOfFollowersIsVideoA ? "text-green-400" : "text-red-400"}>
          Followers: {followers}
        </p>
        <p className={winner.winnerOfViewsIsVideoA ? "text-green-400" : "text-red-400"}>
          Views: {views}
        </p>
        <p className={winner.winnerOfLikesIsVideoA ? "text-green-400" : "text-red-400"}>
          Likes: {likes}
        </p>
        <p className={winner.winnerOfCommentsIsVideoA ? "text-green-400" : "text-red-400"}>
          Comments: {comments}
        </p>
        <p>Duration: {duration}s</p>
      </div>

      <div
        className={`mt-4 ${
          winner.winnerOfEngagementIsVideoA ? "text-green-400" : "text-red-400"
        } font-semibold`}
      >
        Engagement: {engagement}%
      </div>
    </div>
  );
}

function calcEngagement(video) {
  const views = Number(video?.view_count == "N/A" ? 0 : video?.view_count);
  const likes = Number(video?.like_count == "N/A" ? 0 : video?.like_count);
  const comments = Number(video?.comment_count == "N/A" ? 0 : video?.comment_count);

  if (views <= 0) return "0.00";

  return (((likes + comments) / views) * 100).toFixed(2);
}