import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

export const CONVERSION_ASSET_KINDS = ["original", "output", "preview"] as const;

/**
 * Metadata for a file belonging to a conversion. The file itself lives in
 * private storage under `storageKey`; binaries are never stored in MongoDB.
 */
const conversionAssetSchema = new Schema(
  {
    conversionId: {
      type: Schema.Types.ObjectId,
      ref: "Conversion",
      required: true,
      index: true,
    },
    kind: { type: String, enum: CONVERSION_ASSET_KINDS, required: true },
    storageKey: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    width: Number,
    height: Number,
  },
  { timestamps: true, collection: "conversionAssets" },
);

export type ConversionAssetDocument = InferSchemaType<typeof conversionAssetSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const ConversionAssetModel: Model<InferSchemaType<typeof conversionAssetSchema>> =
  (mongoose.models.ConversionAsset as Model<
    InferSchemaType<typeof conversionAssetSchema>
  >) ?? mongoose.model("ConversionAsset", conversionAssetSchema);
