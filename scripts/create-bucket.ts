/**
 * Creates the private S3 bucket named by S3_BUCKET (development helper for
 * the `s3` compose profile; production buckets are provisioned separately).
 *
 *   npm run storage:create-bucket
 */
import { BucketAlreadyOwnedByYou, CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv } from "@/server/config/env";

async function main() {
  const env = getServerEnv();
  if (env.STORAGE_DRIVER !== "s3" || !env.S3_BUCKET) {
    throw new Error("Set STORAGE_DRIVER=s3 and S3_BUCKET first.");
  }
  const client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID ?? "", secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "" },
  });
  try {
    await client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
    console.log(`Created bucket ${env.S3_BUCKET}`);
  } catch (error) {
    if (error instanceof BucketAlreadyOwnedByYou) console.log(`Bucket ${env.S3_BUCKET} already exists`);
    else throw error;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
