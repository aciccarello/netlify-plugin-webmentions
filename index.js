// Uses the CJS compatibility wrapper from @aciccarello/webmention
const { Webmention } = require("@aciccarello/webmention");

const {
  CONTEXT,
  URL,
  WEBMENTION_LIMIT,
  WEBMENTION_FEED_LIMIT,
  WEBMENTION_FEED_PATH,
  WEBMENTION_BASE_URL,
  WEBMENTION_SINCE,
} = process.env;

function getFeedUrl(inputs) {
  const feedPath = inputs.feedPath || WEBMENTION_FEED_PATH || "";
  const baseUrl = inputs.baseUrl || WEBMENTION_BASE_URL || URL;
  // Ensure there are no leading or trailing slashes in the base URL and feed path
  return `${baseUrl.replace(/\$/, "")}/${feedPath.replace(/^\//, "")}`;
}

// Shared between onPreBuild and onSuccess within the same build run.
// This is safe because all plugin event handlers run in the same Node.js process.
let discoveredSinceDate;

module.exports = {
  async onPreBuild({ inputs }) {
    if (inputs.since || WEBMENTION_SINCE) {
      console.log(
        "Skipping fetching latest webmention date because 'since' is already set",
      );
      return;
    }

    try {
      const { fetchLatestPostDate } = await import("@aciccarello/webmention");
      const feedUrl = getFeedUrl(inputs);
      const latestDate = await fetchLatestPostDate(feedUrl);
      if (latestDate) {
        discoveredSinceDate = latestDate.toISOString();
        console.log("Latest webmention date found:", discoveredSinceDate);
      } else {
        console.log("No webmention date found in feed");
      }
    } catch (e) {
      console.warn("Failed to fetch latest webmention date:", e);
    }
  },
  async onSuccess({ utils, constants, inputs }) {
    const limit = inputs.limit || WEBMENTION_LIMIT || 10;
    const feedLimit = inputs.feedLimit || WEBMENTION_FEED_LIMIT || 5;
    const since =
      inputs.since || WEBMENTION_SINCE || discoveredSinceDate || undefined;

    const feedUrl = getFeedUrl(inputs);

    if (constants.IS_LOCAL || CONTEXT !== "production") {
      console.log(
        "Skipping discovering webmentions because this isn't a production build",
      );
      return;
    }

    try {
      await new Promise((resolve, reject) => {
        console.log(
          `Discovering up to ${limit} Webmentions in ${feedUrl} with a limit of ${feedLimit} ${
            feedLimit === 1 ? "entry" : "entries"
          }${since ? ` since ${since}` : ""}`,
        );
        console.log("");

        const wm = new Webmention({ limit, feedLimit, send: true, since });

        wm.on("error", (e) => reject(e));

        wm.on("endpoints", (res) => {
          if (res.length === 0) {
            if (wm.mentions.length) {
              console.log(
                `No webmention endpoints found on ${wm.mentions.length} entries`,
              );
            } else {
              console.log("No webmention endpoints found");
            }
          } else {
            res.forEach(({ source, target }) => {
              console.log(`Found link to ${target} on ${source} page`);
            });
          }
          console.log("");
        });

        wm.on("sent", (res) => {
          console.log(
            `Sent ${res.source} to ${res.endpoint.url} (${res.endpoint.type})`,
          );
          if (res.error) {
            console.log(`Error sending to ${res.endpoint.url}: ${res.error}`);
          }
          console.log("");
        });

        wm.on("end", () => {
          resolve();
        });

        wm.fetch(feedUrl);
      });
    } catch (e) {
      utils.build.failPlugin(e);
    }
  },
};
