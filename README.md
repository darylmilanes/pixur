# pixur 2.3.2

A device-local collage and carousel editor. Open the [app](https://darylmilanes.com/pixur/) over HTTPS or serve this folder on localhost. No build, accounts, API keys, or Firebase configuration are required.

## Make a carousel

1. Select 2–20 photos. In Layout, choose Horizontal for rows, Vertical for columns, or either Diagonal direction for angled bands. Drag Angle to set the slope from 1° to 89° relative to horizontal. Auto follows the canvas proportions. For a panorama, select Smart and use + beside the slide count for a continuous layout across up to ten slides. The aspect ratio applies to each slide.
2. Use the panorama slider or Fit all on long projects. Dashed lines are slide boundaries. Preview lets you swipe between slides.
3. Drag to crop or pinch to zoom. Press and hold a photo, then drop it on another to swap. Tapping two frames also works. Tap once to access Replace and Delete. Removing a photo changes only the project, and the last remaining photo can be replaced. In Layout, drag a white handle between neighboring cells to resize them together. Choose Arrange from the tool menu to move and resize frames, rotate, flip and change the stacking order. Changing layout, ratio or slide count rebuilds frames. Undo restores the previous arrangement.
4. Text supports three independently positioned labels and one imported font per project, up to 3 MB. Saved stickers from earlier projects remain visible. Favorite templates have a star in Layout.
5. In Export collage choose JPEG or PNG and the long edge per slide. Choose one slide or Prepare all slides. On iOS choose Save Image from the share sheet. On Android select a compatible gallery or Photos target if available. Without file sharing, press and hold an exported preview for device options. Only explicit ZIP actions download archives. Export resolution does not recover source detail lost during scaling.

## Storage and updates

Wait for Saved before closing. Projects are local to this browser and origin. Clearing website data or device storage eviction may remove them. Undo and redo cover up to 40 in-session states. Use the project menu to rename, duplicate, back up or delete. Project backups are ZIP files with original photos (including any embedded metadata), edit settings and any imported font. Keep them private. Restore an unmodified Pixur backup from the main menu. Restoration adds a separate copy. Slide ZIPs contain finished pictures only.

## Deployment

Publish the root of main through GitHub Pages. Keep all scripts, icons and the manifest together. On updates change the asset query strings and service worker cache name together. Visit online once before offline use. Refresh app checks for a new worker and attempts to reopen the saved project. For an older build without Refresh app, close all Pixur tabs and reopen online after the worker installs.

## Release history

- 2.3.2 supports whole-collage and single-photo filters and explains over-limit photo selections.
- 2.3.1 adds adjustable diagonal angles with project and backup support.

- 2.3 adds four basic grids, a 2.5-second startup intro and explicit save confirmations. Tap the project name for manual save. Background saves stay quiet. A share confirmation indicates handoff to the device, which controls the final destination.

- 2.2 adds adjustable grid dividers, drag-to-swap, photo replacement and deletion, and a dedicated zoom control row. The Stickers tool was retired.

- 2.1 adds overlay menus, portrait and landscape orientations, horizontal and vertical slide flow, and image sharing without automatic downloads. On phones the preview uses 60% of the usable height, controls 30% and navigation 10%. Landscape screens use a side-by-side editor.

- 1.8 adds slide layout, guides, swipe preview, individual image export and ZIP downloads.
- 1.9 adds free placement, photo transforms, stickers, text effects, custom fonts and ratios, favorites, duplication and undo/redo.
- 2.0 adds backups, storage information, panorama navigation, responsive controls, app updates, versioned offline assets and memory adjustments.

Before publishing changes, test small and large projects with portrait and landscape photos. Check the seam between exported slides, browser file sharing, storage failures, backup restoration, offline startup, keyboard navigation, and reopening after a service worker upgrade.
