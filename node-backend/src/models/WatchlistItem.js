import mongoose from "mongoose";

const watchlistItemSchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    targetPrice: {
      type: Number,
      default: null,
    },
    note: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

export const WatchlistItem = mongoose.model("WatchlistItem", watchlistItemSchema);
