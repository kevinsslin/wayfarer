# Follow geo links on the map

Enable **Follow geo link on map** in Wayfarer's settings to select a mapped
stop by clicking or tapping its geo link. It works in Reading view and Live
Preview, on desktop and mobile. In Source mode, and in Live Preview when the
caret is inside the link (so its syntax shows), a click or tap places the caret
as usual so the link stays editable. The option is off by default and is separate
from desktop cursor following. Short editor taps are handled before the
editor's own link action; scrolling, pinching and long presses stay native.

An existing map is reused, preferring one already showing the note. A new
map opens on All. A compatible day filter stays selected; a filter that would
hide the clicked stop is cleared. A map in a collapsed sidebar or behind
another tab is revealed; on mobile the map tab is opened. Repeated
visits to the same coordinates select the occurrence clicked in the note.
The ready mobile map takes focus directly. Returning to the note cancels
pending link navigation, including a slow read or map creation.

Only an ordinary primary click/tap is handled. The real external link target
is retained: right-click, middle-click, modified clicks and Android long-press
are left to Obsidian. Menu choices depend on the host and platform. The small
external-link arrow is part of the same link, not a separate external button.
Google Maps links keep their normal external action. There is no change to Markdown or saved location data.

Only geo stops included in the mapped plan are followed. Any other geo link
(in code, comments, unmapped research sections, an indented note under a stop,
or a note without a trip) keeps opening externally. A stale rendered source
reference is rejected rather than selecting another visit.
