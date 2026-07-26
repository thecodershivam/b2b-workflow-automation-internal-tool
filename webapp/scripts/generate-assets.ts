import sharp from "sharp";
import { readFileSync } from "fs";
import { join } from "path";

const publicDir = join(import.meta.dirname, "../public");

async function generateOgImage() {
  const svg = readFileSync(join(publicDir, "og-image.svg"));
  await sharp(svg)
    .resize(1200, 630)
    .png({ quality: 90 })
    .toFile(join(publicDir, "og-image.png"));
  console.log("Created og-image.png (1200x630)");
}

async function generateFavicon() {
  const svg = readFileSync(join(publicDir, "logo.svg"));

  // Generate 32x32 favicon as PNG
  await sharp(svg)
    .resize(32, 32)
    .png()
    .toFile(join(publicDir, "favicon-32.png"));

  // Generate ICO-compatible 32x32 PNG and wrap as ICO
  const png16 = await sharp(svg).resize(16, 16).png().toBuffer();
  const png32 = await sharp(svg).resize(32, 32).png().toBuffer();
  const png48 = await sharp(svg).resize(48, 48).png().toBuffer();

  // Create ICO file manually (simple ICO format with PNG data)
  const images = [png16, png32, png48];
  const sizes = [16, 32, 48];

  // ICO header: 6 bytes
  const headerSize = 6;
  const entrySize = 16; // per image
  const dataOffset = headerSize + entrySize * images.length;

  let totalSize = dataOffset;
  for (const img of images) totalSize += img.length;

  const ico = Buffer.alloc(totalSize);

  // Header
  ico.writeUInt16LE(0, 0);     // reserved
  ico.writeUInt16LE(1, 2);     // type: ICO
  ico.writeUInt16LE(images.length, 4); // count

  let offset = dataOffset;
  for (let i = 0; i < images.length; i++) {
    const entryOffset = headerSize + i * entrySize;
    ico.writeUInt8(sizes[i] === 256 ? 0 : sizes[i], entryOffset);     // width
    ico.writeUInt8(sizes[i] === 256 ? 0 : sizes[i], entryOffset + 1); // height
    ico.writeUInt8(0, entryOffset + 2);   // color palette
    ico.writeUInt8(0, entryOffset + 3);   // reserved
    ico.writeUInt16LE(1, entryOffset + 4); // color planes
    ico.writeUInt16LE(32, entryOffset + 6); // bits per pixel
    ico.writeUInt32LE(images[i].length, entryOffset + 8); // size
    ico.writeUInt32LE(offset, entryOffset + 12); // offset
    images[i].copy(ico, offset);
    offset += images[i].length;
  }

  const { writeFileSync } = await import("fs");
  writeFileSync(join(publicDir, "favicon.ico"), ico);
  console.log("Created favicon.ico (16/32/48px)");
}

async function generateAppleTouchIcon() {
  const svg = readFileSync(join(publicDir, "logo.svg"));
  await sharp(svg)
    .resize(180, 180)
    .png()
    .toFile(join(publicDir, "apple-touch-icon.png"));
  console.log("Created apple-touch-icon.png (180x180)");
}

await generateOgImage();
await generateFavicon();
await generateAppleTouchIcon();
console.log("All assets generated!");
