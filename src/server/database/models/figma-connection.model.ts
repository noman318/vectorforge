import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A user's link to Figma: their personal access token, encrypted with
 * `secret-box` (the user ID is bound as authenticated data). The plaintext
 * token is never stored or returned to the browser.
 */
const figmaConnectionSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    token: {
      type: new Schema(
        {
          iv: { type: String, required: true },
          tag: { type: String, required: true },
          data: { type: String, required: true },
        },
        { _id: false },
      ),
      required: true,
    },
    /** Figma account shown in Settings, e.g. "@ada". */
    figmaHandle: { type: String, required: true },
  },
  { timestamps: true, collection: "figmaConnections" },
);

export type FigmaConnectionDocument = InferSchemaType<typeof figmaConnectionSchema>;

export const FigmaConnectionModel: Model<FigmaConnectionDocument> =
  (mongoose.models.FigmaConnection as Model<FigmaConnectionDocument>) ??
  mongoose.model("FigmaConnection", figmaConnectionSchema);
