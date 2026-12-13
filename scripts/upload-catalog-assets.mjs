import { readFile, realpath } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { cloudEnvironment } from "./database/cloud.mjs";
// Trusted CLI only. No customer-facing upload route and no production target.
const manifestPath = process.argv
  .find((arg) => arg.startsWith("--manifest="))
  ?.slice(11);
if (!manifestPath)
  throw Error(
    "Provide --manifest=path.json; see docs/supabase-v2.md. Dry-run is the default.",
  );
const apply = process.argv.includes("--apply");
const configuration = await cloudEnvironment();
const env = configuration.MACHMO_ENV;
const url = configuration.NEXT_PUBLIC_SUPABASE_URL;
if (!url || !["dev", "staging"].includes(env))
  throw Error(
    "Uploads are restricted to dev or explicitly authorized staging.",
  );
const target = new URL(url);
if (
  target.protocol !== "https:" ||
  target.hostname !== `${configuration.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co` ||
  !configuration.SUPABASE_EXPECTED_PROJECT_REF
)
  throw Error("Storage URL must match the configured Cloud project");
if (
  env === "staging" &&
  (!process.argv.includes("--staging-authorized") ||
    target.hostname !==
      `${configuration.SUPABASE_EXPECTED_PROJECT_REF}.supabase.co` ||
    !configuration.SUPABASE_EXPECTED_PROJECT_REF)
)
  throw Error(
    "Staging upload authorization and exact project ref are required",
  );
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
if (!Array.isArray(manifest) || manifest.length > 200)
  throw Error("Invalid asset manifest");
const root = await realpath("public");
const prepared = [];
for (const entry of manifest) {
  if (
    entry.authorized !== true ||
    entry.verified !== true ||
    typeof entry.path !== "string" ||
    !/^[-a-f0-9]{36}$/i.test(entry.productId) ||
    (entry.variantId && !/^[-a-f0-9]{36}$/i.test(entry.variantId))
  )
    throw Error(
      "Every asset requires explicit authorization, verification, and valid product/variant IDs",
    );
  const path = await realpath(resolve(root, entry.path));
  if (!path.startsWith(root + sep))
    throw Error("Asset path must resolve inside public/");
  let data = await readFile(path);
  let bucket, mime, suffix;
  if (entry.kind === "document") {
    if (
      data.length > 26214400 ||
      data.subarray(0, 5).toString() !== "%PDF-" ||
      !data.subarray(-1024).includes(Buffer.from("%%EOF")) ||
      /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/.test(
        data.toString("latin1"),
      )
    )
      throw Error(
        "Invalid or active PDF content; use a manually verified passive PDF",
      );
    if (
      ![
        "datasheet",
        "pinout",
        "schematic",
        "manual",
        "reference",
        "code",
        "cad",
        "other",
      ].includes(entry.documentType) ||
      typeof entry.title !== "string" ||
      entry.title.length < 1 ||
      entry.title.length > 250
    )
      throw Error("Document type and title are required");
    bucket = "datasheets";
    mime = "application/pdf";
    suffix = "pdf";
  } else if (entry.kind === "image") {
    if (data.length > 10485760) throw Error("Image exceeds 10 MiB");
    const image = sharp(data, { limitInputPixels: 40000000, animated: false });
    const meta = await image.metadata();
    if (
      !["jpeg", "png", "webp", "avif", "heif"].includes(meta.format) ||
      meta.pages > 1
    )
      throw Error("Only static JPEG/PNG/WebP/AVIF raster images are allowed");
    // Decode and re-encode to strip metadata and reject malformed/polyglot content.
    data = await image.rotate().webp({ quality: 90 }).toBuffer();
    if (data.length > 10485760) throw Error("Normalized image exceeds 10 MiB");
    bucket = "product-images";
    mime = "image/webp";
    suffix = "webp";
  } else throw Error("Unsupported asset kind");
  const hash = createHash("sha256").update(data).digest("hex");
  const objectPath = `${entry.productId}/${entry.variantId ?? "shared"}/${hash}.${suffix}`;
  prepared.push({ entry, data, bucket, mime, objectPath });
}
if (apply) {
  const key = configuration.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw Error("Missing trusted server credentials");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  for (const { entry, data, bucket, mime, objectPath } of prepared) {
    const { data: product, error: productError } = await client
      .from("products")
      .select("id")
      .eq("id", entry.productId)
      .maybeSingle();
    if (productError || !product) throw Error("Asset product is missing");
    if (entry.variantId) {
      const { data: variant, error } = await client
        .from("product_variants")
        .select("id")
        .eq("id", entry.variantId)
        .eq("product_id", entry.productId)
        .maybeSingle();
      if (error || !variant)
        throw Error("Asset variant does not belong to product");
    }
    const result = await client.storage
      .from(bucket)
      .upload(objectPath, data, { contentType: mime, upsert: false });
    if (
      result.error &&
      !["Duplicate", "409"].includes(String(result.error.statusCode)) &&
      !result.error.message.toLowerCase().includes("already exists")
    )
      throw Error("Storage upload failed");
    const assetUrl = client.storage.from(bucket).getPublicUrl(objectPath)
      .data.publicUrl;
    const hex = createHash("sha256")
      .update(`machmo-asset:${objectPath}`)
      .digest("hex");
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    const table =
      entry.kind === "document" ? "product_documents" : "product_images";
    const existing = await client
      .from(table)
      .select("id,product_id,url")
      .eq("id", id)
      .maybeSingle();
    if (existing.error) throw Error("Could not verify asset record");
    if (existing.data) {
      if (
        existing.data.product_id !== entry.productId ||
        existing.data.url !== assetUrl
      )
        throw Error("Asset record conflict requires reconciliation");
      continue;
    }
    const row = {
      id,
      product_id: entry.productId,
      variant_id: entry.variantId ?? null,
      url: assetUrl,
      ...(entry.kind === "document"
        ? {
            title: entry.title,
            document_type: entry.documentType,
            file_size: data.length,
          }
        : {
            alt_text: entry.alt ?? "",
            image_type: entry.imageType ?? "photo",
          }),
    };
    const { error } = await client.from(table).insert(row);
    if (error)
      throw Error(
        "Asset relationship insert failed; uploaded content-addressed object remains public for review",
      );
  }
}
console.log(
  JSON.stringify({
    mode: apply ? "apply" : "dry-run",
    validated: prepared.length,
    uploaded: apply ? prepared.length : 0,
    publicAssets: true,
  }),
);
