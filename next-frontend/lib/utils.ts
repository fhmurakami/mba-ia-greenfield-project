import { createCn } from "cn/config";

export const cn = createCn({
  extend: {
    theme: {
      text: [
        "display",
        "h1",
        "h2",
        "h3",
        "body-lg",
        "body-md",
        "caption",
        "label-md",
        "label-lg",
        "label-xl",
        "label-2xl",
        "helper",
        "overlay",
      ],
      radius: ["0-5", "1", "1-5", "2", "3", "4", "5", "6"],
      spacing: ["0-5", "1-5", "2-5", "3-5"],
      shadow: [
        "card",
        "drawer-left",
        "button-focus",
        "showcase-card",
        "focus-ring",
      ],
      "font-weight": ["400", "500", "600", "700"],
    },
  },
});
