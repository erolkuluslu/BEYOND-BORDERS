# Preparing and checking media

Photos are decoded in the browser, flattened on a cream background and re-encoded as still WebP. This removes the source metadata, including EXIF location. Photos must fit within 1920 × 1920 pixels and 500,000 bytes each. A browser without WebP encoding support needs another browser for this step.

Clips must fit within 1280 × 720 pixels (or the portrait equivalent), 60 seconds and 10,000,000 bytes. Use H.264 in an MP4 container with optional AAC audio. Shorten clips slightly if an export app adds audio padding at the 60-second mark. **Remove location and other private metadata from videos before sharing.** Compatible MP4 clips are passed through to preserve quality and can retain their metadata.

For other playable clips within the time limit, the page tries real-time resizing and recording with browser APIs. Keep the tab visible and check the preview, including its sound. Device, codec and browser support vary. If conversion fails, use your device's editor to export at 720p or smaller, then select that file. No media goes to an external conversion service.

## Review checklist

1. Play the entire clip and open each photo. Check the content, captions, sound and sharing permission. Inspect video metadata before publishing. Export a clean copy if needed.
2. The browser, Worker and publication checks share the same size, container and timing rules. The parser accepts a conservative subset of WebP and MP4. It rejects extra WebP metadata chunks, checks declared dimensions, and checks MP4 movie, track and sample timing, including fragmented files. It does not decode video or image bitstreams or certify that every frame is playable.
3. Run `node --experimental-strip-types --test tests/media.test.ts` to check the parser. For a browser check, try a high-resolution JPEG, an MP4 that already meets the limits, a 1080p clip with sound, and a clip over 60 seconds. Confirm the preview and progress, a clear fallback on unsupported devices and rejection of the long clip. Check on a real phone before inviting participants.

Container and browser references include the [WebP specification](https://developers.google.com/speed/webp/docs/riff_container), [ISO BMFF byte stream format](https://www.w3.org/TR/mse-byte-stream-format-isobmff/), [captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/captureStream) and [MediaRecorder codec detection](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static).
