import mongoose from "mongoose";

const analysisNoteSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    sentiment: {
      type: String,
      enum: ["Bullish", "Bearish", "Neutral"],
      default: "Neutral",
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    priceAtNote: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

export const AnalysisNote = mongoose.model("AnalysisNote", analysisNoteSchema);
