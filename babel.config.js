// babel.config.js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [["babel-preset-expo", { jsxRuntime: "automatic" }]],
    plugins: [
      // hvis du bruger reanimated:
      // "react-native-reanimated/plugin",
    ],
  };
};
