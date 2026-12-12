import sharp from "sharp";
import { fileURLToPath } from "node:url";

const source = new URL("../client/public/affix-logo.png", import.meta.url);
const { data, info } = await sharp(fileURLToPath(source))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const black = Buffer.alloc(info.width * info.height * 4);
const orange = Buffer.alloc(info.width * info.height * 4);
const fullColor = Buffer.alloc(info.width * info.height * 4);

for (let pixel = 0; pixel < info.width * info.height; pixel += 1) {
  const input = pixel * info.channels;
  const output = pixel * 4;
  const [red, green, blue] = [data[input], data[input + 1], data[input + 2]];
  const isOrange = red - green > 10 || red - blue > 10;
  const orangeAlpha = Math.max(
    0,
    Math.min(
      255,
      Math.round(((255 - green) / 165 + (255 - blue) / 218) * 127.5)
    )
  );
  const blackAlpha = Math.max(
    0,
    Math.min(255, Math.round(255 - (red + green + blue) / 3))
  );

  for (const layer of [black, orange]) {
    layer[output] = 255;
    layer[output + 1] = 255;
    layer[output + 2] = 255;
  }
  black[output + 3] = isOrange ? 0 : blackAlpha;
  orange[output + 3] = isOrange ? orangeAlpha : 0;
  fullColor[output] = isOrange ? 239 : 5;
  fullColor[output + 1] = isOrange ? 90 : 5;
  fullColor[output + 2] = isOrange ? 37 : 5;
  fullColor[output + 3] = isOrange ? orangeAlpha : blackAlpha;
}

await Promise.all([
  sharp(black, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toFile(
      fileURLToPath(
        new URL("../client/public/affix-logo-black-mask.png", import.meta.url)
      )
    ),
  sharp(orange, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toFile(
      fileURLToPath(
        new URL("../client/public/affix-logo-orange-mask.png", import.meta.url)
      )
    ),
  sharp(fullColor, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract({ left: 0, top: 20, width: 220, height: 220 })
    .resize(128, 128, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toFile(
      fileURLToPath(new URL("../client/public/favicon.png", import.meta.url))
    ),
]);
