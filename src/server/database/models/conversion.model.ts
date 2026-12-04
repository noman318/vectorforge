import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  CONVERSION_MODES,
  CONVERSION_STATUSES,
  RASTER_INPUT_FORMATS,
} from "@/types/conversion";

const conversionSchema = new Schema(
  {
    userId: { type: String, index: true },

    originalFile: {
      type: new Schema(
        {
          filename: { type: String, required: true },
          format: { type: String, enum: RASTER_INPUT_FORMATS, required: true },
          size: { type: Number, required: true },
          width: { type: Number, required: true },
          height: { type: Number, required: true },
        },
        { _id: false },
      ),
      required: true,
    },

    // Engine and options are chosen when the conversion is queued (Phase 2),
    // so they are absent while the status is UPLOADED.
    engine: { type: String },
    options: {
      type: new Schema(
        {
          mode: { type: String, enum: CONVERSION_MODES, required: true },
          detailLevel: { type: Number, required: true },
          colorCount: { type: Number, required: true },
          smoothing: { type: Number, required: true },
          threshold: Number,
          noiseReduction: Number,
          pathSimplification: Number,
          removeBackground: { type: Boolean, required: true },
        },
        { _id: false },
      ),
    },

    status: {
      type: String,
      enum: CONVERSION_STATUSES,
      required: true,
      default: "UPLOADED",
      index: true,
    },

    output: {
      type: new Schema(
        {
          filename: { type: String, required: true },
          format: { type: String, enum: ["svg"], required: true },
          size: { type: Number, required: true },
          width: { type: Number, required: true },
          height: { type: Number, required: true },
        },
        { _id: false },
      ),
    },

    /**
     * BullMQ job ID of the current run. A new ID is issued each time the
     * conversion is queued, so a stale job from an earlier run can detect
     * that it no longer owns the record and exit without writing.
     */
    jobId: { type: String, index: true },
    queuedAt: Date,
    startedAt: Date,
    completedAt: Date,

    processingTimeMs: Number,

    error: {
      type: new Schema(
        {
          code: { type: String, required: true },
          message: { type: String, required: true },
        },
        { _id: false },
      ),
    },

    expiresAt: { type: Date },
  },
  { timestamps: true, collection: "conversions" },
);

export type ConversionDocument = InferSchemaType<typeof conversionSchema> & {
  _id: mongoose.Types.ObjectId;
};

// Reuse the compiled model across hot reloads.
export const ConversionModel: Model<InferSchemaType<typeof conversionSchema>> =
  (mongoose.models.Conversion as Model<InferSchemaType<typeof conversionSchema>>) ??
  mongoose.model("Conversion", conversionSchema);
