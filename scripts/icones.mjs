// Gera somente os tamanhos de instalação. As duas ilustrações originais ficam em assets/.
import { execFileSync } from "node:child_process";
const targets = [
  ["agroleite", 192, "icone-192"],
  ["agroleite", 512, "icone-512"],
  ["adaptativo", 512, "icone-mascara-512"],
  ["agroleite", 180, "apple-touch-icon"],
  ["agroleite", 48, "favicon-48"],
  ["agroleite", 32, "favicon-32"],
];
for (const [source, size, output] of targets) {
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-threads",
      "1",
      "-i",
      "assets/icone-" + source + ".png",
      "-vf",
      "scale=" + size + ":" + size + ":flags=lanczos,format=rgb24",
      "-frames:v",
      "1",
      "-compression_level",
      "9",
      "-threads",
      "1",
      "-update",
      "1",
      "-y",
      "public/" + output + ".png",
    ],
    { stdio: "inherit" },
  );
}
