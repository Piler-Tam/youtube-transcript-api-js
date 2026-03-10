export const WATCH_URL = "https://www.youtube.com/watch?v={videoId}";
export const INNERTUBE_API_URL =
  "https://www.youtube.com/youtubei/v1/player?key={apiKey}";
export const INNERTUBE_CONTEXT = {
  client: {
    clientName: "ANDROID",
    clientVersion: "20.10.38",
  },
};

export function buildWatchUrl(videoId) {
  return WATCH_URL.replace("{videoId}", videoId);
}

export function buildInnertubeApiUrl(apiKey) {
  return INNERTUBE_API_URL.replace("{apiKey}", apiKey);
}