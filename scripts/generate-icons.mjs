import { writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PUBLIC = join(ROOT, "public");

const { default: sharp } = await import(
    pathToFileURL(join(ROOT, "node_modules/sharp/dist/index.mjs")).href
);

const PAPER = "#eef1f2";
const faviconSvg = readFileSync(join(PUBLIC, "favicon.svg"), "utf8");

const renderBadge = (size) =>
    sharp(Buffer.from(faviconSvg), { density: 512 })
        .resize(size, size)
        .png({ compressionLevel: 9 })
        .toBuffer();

const renderPadded = async (size) => {
    const innerSize = Math.round(size * 0.82);
    const badge = await renderBadge(innerSize);
    return sharp({
        create: {
            width: size,
            height: size,
            channels: 4,
            background: PAPER,
        },
    })
        .composite([{ input: badge, gravity: "center" }])
        .png({ compressionLevel: 9 })
        .toBuffer();
};

const targets = [
    ["android-chrome-512x512.png", 512, renderPadded],
    ["android-chrome-192x192.png", 192, renderPadded],
    ["apple-touch-icon.png", 180, renderPadded],
    ["favicon-32x32.png", 32, renderBadge],
    ["favicon-16x16.png", 16, renderBadge],
];

for (const [name, size, renderer] of targets) {
    const buffer = await renderer(size);
    writeFileSync(join(PUBLIC, name), buffer);
    console.log(`${name} (${size}px)`);
}

const icoSizes = [16, 32, 48];
const icoImages = await Promise.all(icoSizes.map((size) => renderBadge(size)));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoImages.length, 4);

let offset = 6 + icoImages.length * 16;
const entries = icoImages.map((png, i) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(icoSizes[i], 0);
    entry.writeUInt8(icoSizes[i], 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
});

writeFileSync(
    join(PUBLIC, "favicon.ico"),
    Buffer.concat([header, ...entries, ...icoImages]),
);
console.log(`favicon.ico (${icoSizes.join(", ")}px)`);
