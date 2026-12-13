/** Guided tours. Convert has three short tours shown as its controls appear. */
export const TOUR_IDS = ["workspace", "convert", "results", "editor", "history", "settings"] as const;

export type TourId = (typeof TOUR_IDS)[number];

/** How a tour ended: run to the last step, or dismissed early. */
export type TourOutcome = "completed" | "skipped";

export interface TourStepDefinition {
  /** `data-tour` value of the element to highlight, or null for a centred message. */
  target: string | null;
  title: string;
  content: string;
  placement?: "top" | "bottom" | "left" | "right" | "center" | "auto";
  /** Also shown on phone-sized screens (otherwise desktop and tablet only). */
  mobile?: boolean;
}

export interface TourDefinition {
  id: TourId;
  /** Name shown in the Help menu. */
  label: string;
  steps: TourStepDefinition[];
}
