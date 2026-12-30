require("dotenv").config();

const allowHttp = process.env.EXPO_PUBLIC_ALLOW_HTTP === "true";
module.exports = ({ config }) => {
  const isProductionBuild =
    process.env.NODE_ENV === "production" ||
    process.env.EAS_BUILD_PROFILE === "preview" ||
    process.env.EAS_BUILD_PROFILE === "production";

  const plugins = new Map();
  for (const plugin of config.plugins || []) {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    plugins.set(name, plugin);
  }
  plugins.set("expo-build-properties", [
    "expo-build-properties",
    {
      android: {
        usesCleartextTraffic: allowHttp && !isProductionBuild,
      },
    },
  ]);

  return {
    ...config,

    plugins: [...plugins.values()],

    android: {
      ...(config.android || {}),
      package: process.env.ANDROID_PACKAGE || "com.kct.hallora",
      versionCode: Number(process.env.ANDROID_VERSION_CODE) || 1,
    },

    extra: {
      ...(config.extra || {}),
      apiUrl: process.env.EXPO_PUBLIC_API_URL || null,
      apiHost: process.env.EXPO_PUBLIC_API_HOST || null,
      apiPort: process.env.EXPO_PUBLIC_API_PORT || null,
      allowHttp,
      sslPinHashes: process.env.EXPO_PUBLIC_SSL_PIN_HASHES || "",
    },
  };
};
