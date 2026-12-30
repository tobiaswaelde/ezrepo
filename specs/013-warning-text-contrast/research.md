# Research: Readable Warning Text in Light Mode

## R1: Where to change the color

- **Finding**: Nuxt UI uses the class `text-warning` for the text and icons of alerts, badges, buttons, and toasts. `bg-warning`, `ring-warning`, and the charts use the same variable `--ui-warning`. Tailwind CSS 4 looks for `--text-color-*` before `--color-*` for text classes.
- **Decision**: Define `--text-color-warning`. Only text classes change, and no component has to be edited.
- **Alternatives considered**: Change `--ui-warning` in light mode: also darkens backgrounds, dots, and charts. Compound variants in `app.config.ts`: has to be repeated for each component and variant, and misses plain `text-warning`. Neutral text with a yellow icon: the icon would stay below 3:1.

## R2: Shade

- **Finding**: `yellow-700` reaches 4.3:1 and is not sufficient. Measured in the browser, `yellow-800` reaches 6.4:1 for titles and badges, 6.2:1 for counters in the sidebar, and 5.2:1 for descriptions. The issue had calculated slightly lower values.
- **Decision**: `yellow-800` in light mode. Dark mode keeps `--ui-warning`, measured with at least 7.7:1.

## R3: Solid warnings

- **Finding**: The notice about missing provider accounts in the dialog for adding repositories has no `variant`, so it shows white text on solid yellow. It is the only one.
- **Decision**: Give it the style of all other warnings.

## R4: Other colors

- **Decision**: Not part of this feature. The same mechanism can be used with one line for each color, but `text-primary` and the others are also used for links, buttons, and active navigation entries, which would change the look of the whole application.
