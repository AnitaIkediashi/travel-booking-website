import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    unoptimized: process.env.NODE_ENV === "development",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "loremflickr.com",
      },
      {
        protocol: "https",
        hostname: "picsum.photos",
        pathname: "/**",
      },
      { protocol: "https", hostname: "flagcdn.com" },
      { protocol: "https", hostname: "images.kiwi.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
    qualities: [25, 50, 75, 100],
  },
  experimental: {
    globalNotFound: true,
    // serverActions: {
    //   allowedOrigins: ["qn5d8q0g-3000.uks1.devtunnels.ms", "localhost:3000"],
    // },
  },
};

export default nextConfig;
