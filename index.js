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
  return `${baseUrl.replace(/\/$/, "")}/${feedPath.replace(/^\//, "")}`;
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
      const { discoverAndSendWebmentions } =
        await import("@aciccarello/webmention");

      /** @type {Set<string>} List of entry (post) URLs */
      const entries = new Set();
      /** @type {Set<string>} List of webmention endpoint URLs */
      const endpoints = new Set();
      const sent = [];
      const errors = [];

      const entryPlural = pluralize("entry", "entries");
      const webmentionPlural = pluralize("webmention");
      const linkPlural = pluralize("link");
      const wasPlural = pluralize("was", "were");

      console.log(
        `Discovering up to ${limit} Webmentions in ${feedUrl} with a limit of ${feedLimit} ${entryPlural(feedLimit)}${since ? ` since ${since}` : ""}`,
      );
      console.log("");

      for await (const result of discoverAndSendWebmentions(feedUrl, {
        limit,
        feedLimit,
        send: false,
        since,
        log: (event) => {
          if (event.type === "entry") {
            entries.add(event.url);
          }
        },
      })) {
        endpoints.add(result.endpoint);
        console.log(`Found link to ${result.target} on ${result.source} page`);
        if (result.error) {
          errors.push(result);
          console.error(
            `Error sending mention to ${result.endpoint}: ${result.error}`,
          );
        } else {
          sent.push(result);
          console.log(`Sent ${result.source} to ${result.endpoint}`);
        }
      }
      console.log("");

      if (endpoints.size === 0) {
        if (entries.size > 0) {
          console.log(
            `No webmention endpoints found on ${entries.size} entries`,
          );
        } else {
          console.log("No webmention endpoints found");
        }
        console.log("");
      }

      let summary =
        `${sent.length} ${webmentionPlural(sent.length)} sent` +
        ` from ${entries.size} checked ${entryPlural(entries.size)}`;

      let text = `${entries.size || "No"} ${entryPlural(entries.size)} found`;
      if (since) {
        text += ` that ${wasPlural(entries.size)} published/updated since ${since}`;
      }
      text += ` (feedLimit: ${feedLimit})`;
      if (entries.size > 0) {
        text += ` [${Array.from(entries).join(", ")}]`;
        text += ` containing ${endpoints.size || "no"} ${linkPlural(endpoints.size)}`;
        if (endpoints.size > 0) {
          text += ` [${Array.from(endpoints).join(", ")}]`;
          text += ` with ${sent.length || "no"} ${webmentionPlural(sent.length)} sent`;
          text += ` (limit: ${limit})`;
          if (sent.length > 0) {
            text += ` [${sent.map((s) => s.endpoint).join(", ")}]`;
          }
        }
      }
      if (errors.length > 0) {
        text += ` with the following ${errors.length === 1 ? "error" : "errors"}: [${errors.map((e) => e.endpoint + ": " + e.error).join(", ")}]`;
      }

      utils.status.show({
        title: "Webmention Sender",
        summary,
        text,
      });
    } catch (e) {
      utils.build.failPlugin(e);
    }
  },
};

/** Util to create a function that returns the singular or plural form based on the count */
function pluralize(singular, plural = singular + "s") {
  return function (count) {
    return count === 1 ? singular : plural;
  };
}
