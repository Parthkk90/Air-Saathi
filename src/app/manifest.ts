import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Air Saathi — Voice Kirana Assistant",
    short_name: "Air Saathi",
    description:
      "Voice-first Indian kirana shopping assistant. Speak in Hindi, Marathi, Tamil, Bengali, Telugu, or English.",
    start_url: "/",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#f59e0b",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
