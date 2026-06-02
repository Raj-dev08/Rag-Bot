import mongoose from "mongoose";

const newMsgSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        content: {
            type: String,
            required: true
        },
        isAI: {
            type: Boolean,
            default: false
        },
        isVideo:{
            type: Boolean,
        },
        metadata:{
            type: Object,
            default: null
        }
    },
    {
        timestamps: true
    }
);

const Msg = mongoose.model("Msg", newMsgSchema);

export default Msg;