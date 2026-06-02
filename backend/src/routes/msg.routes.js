import { sendLinks, sendMsg, getMessages } from "../controller/msg.controller.js";
import Router from "express";

const router = Router();

router.get("/get-messages", getMessages);
router.post("/send-links", sendLinks);
router.post("/send-msg", sendMsg);


export default router;