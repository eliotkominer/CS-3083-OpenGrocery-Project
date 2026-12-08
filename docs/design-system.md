# OpenGrocery design system

Approved December 7, 2026. This specification applies to the shopper interface and the administrator workspace. The shopper interface leads with product discovery, package identity, branch information, and price. The workspace uses denser inventories and reports with the same colors and controls.

## Color tokens

| Semantic role | Light | Dark |
| --- | --- | --- |
| Canvas | `#F6F8F4` | `#101A15` |
| Panel | `#FFFFFF` | `#18251D` |
| Primary text | `#18271D` | `#EEF5EF` |
| Supporting text | `#486053` | `#B0C2B4` |
| Primary action | `#236243` | `#9BDBAF` |
| Text on primary action | `#FFFFFF` | `#102418` |
| Primary hover | `#184A33` | `#B4E8C4` |
| Selected surface | `#E5F2E8` | `#203829` |
| Decorative border | `#D6DFD5` | `#354A3D` |
| Control border | `#718478` | `#718A7A` |
| Focus ring | `#2456AD` | `#A3C8FF` |
| Success text / surface | `#1C5737` / `#E8F4EB` | `#A4E0B6` / `#203829` |
| Warning text / surface | `#64420B` / `#FFF1D5` | `#F9D88B` / `#382C15` |
| Error text / surface | `#8C2427` / `#FCEBEC` | `#FFB4AD` / `#3A1E20` |
| Information text / surface | `#194F78` / `#EBF4FC` | `#ADD5FF` / `#1C2F45` |

Follow system light/dark preference and declare the color scheme for native controls. Verify rendered contrast, including notices and danger actions. Aim for at least 4.5:1 for normal text and 3:1 for necessary control boundaries and focus indicators. Use explicit text for status and selected states.

## Typography and spacing

- Use a compact OpenGrocery wordmark and the system sans stack. Start with 16px body text, 14px supporting text, 18–20px section headings, and 24–32px page titles and key totals. Use tabular digits for money and counts.
- Use the 4, 8, 12, 16, 24, 32, and 48px spacing scale. Start with 16px page gutters, 24px tablet gutters, and 32px desktop gutters. Use 8px control corners, 12px panel corners, and 1px separators. Reserve elevation for floating UI.
- Shopper content can grow to about 1120px, with credential pages around 440px. Use a roughly 220px desktop sidebar for admin. Start with a single-column layout. Add catalog columns near 600px and 960px, and enable the admin sidebar and data tables when the actual available width fits.

## Shared patterns

- **Navigation.** Keep shopping destinations and account controls easy to reach. Use an accessible, text-labelled compact menu for narrow layouts. The admin workspace identifies itself and links back to public browsing. Use current-page semantics, a visible active treatment, a skip link, and one main landmark. After a route change, focus a stable content target. Filter changes keep focus in the control.
- **Controls.** Use buttons for actions, links for destinations, visible field labels, and native selects where practical. Make primary actions about 44px high. Provide a clear focus ring with space around it. Use labelled hints, relevant input modes and autocomplete, and visible validation. Any disclosure, expandable editor, or dialog has intentional focus entry and return.
- **Data.** Use semantic, captioned tables when columns fit. Narrow product/basket cards and inventory rows keep the entity and decision together. Include package, branch/address, date, and exact price where applicable. Use text such as “Lowest recorded price” or “Missing 1 price” to carry the result. Keep long names and large valid prices readable.
- **Feedback.** Share semantic notices and error loading patterns. Provide separate loading, empty inventory, filtered no-match, missing price, and failed request states. Keep confirmed write notices distinct from refresh errors. Reserve room for status without shifting focused controls unnecessarily. Honor reduced-motion and forced-color preferences.
- **Visual references.** Adapt useful search, package identification, and price hierarchy from the research. OpenGrocery keeps its own layout, copy and assets. Introduce real package images only when accurate approved assets exist.

