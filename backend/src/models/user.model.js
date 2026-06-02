import mongoose from "mongoose";

const newUserSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true
        },
        name: {
            type: String,
            required: true,
        },
        password: {
            type: String,
            required: true
        },
    }
)

const User = mongoose.model("User", newUserSchema);

export default User;