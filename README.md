# Netlify Build Plugin: Automatically discover any webmentions and send them after every production build

> **Note:** This is a fork of the [netlify-plugin-webmentions](https://github.com/CodeFoodPixels/netlify-plugin-webmentions) repo

Automatically discover any webmentions and send them after every production build.

This plugin will send webmentions to any mentioned websites that have a webmention endpoint after every production build.
The plugin can be used without any configuration if using the defaults.
A summary of what webmentions were sent will be shown on the build page.

The plugin will only send mentions for posts with publish or updated dates after newest date on the page pre-build.
Note that this plugin no longer supports RSS feeds and expects a microformats feed.

## Usage

### File based installation
To use file based installation, add this package to your `devDependencies`: 

```
npm install -D @aciccarello/netlify-plugin-webmentions
```

Then add the following lines to your `netlify.toml` file:

```toml
[[plugins]]
  package = "@aciccarello/netlify-plugin-webmentions"

	[plugins.inputs]

	# The base url of your site (optional, default: main URL set in Netlify)
	baseUrl = "https://example.com"

	# Path to the feed URL (optional, default: /)
	feedPath = "/posts/"

	# Maximum number of feed entries to check for mentions (optional, default: 5)
  feedLimit = 5
	# Maximum number of links to send mentions to (optional, default: 10)
	limit = 10
  # Date posts should be newer than, set to override the last post date pre-build check
  since = '1900-01-01'
```

Note: The `[[plugins]]` line is required for each plugin, even if you have other plugins in your `netlify.toml` file already.
