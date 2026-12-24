import type { MapNode, StrategyMap } from "@shared/strategy-map";

// Shown until an objective is mapped: roles only, nothing real, never savable.
const n = (id: string, title: string, subtitle: string, summary: string): MapNode => ({ id, title, subtitle, summary, status: "missing", records: [] });

export const EXAMPLE_MAP: StrategyMap = {
  objective: "",
  intent: "introduction",
  topic: "",
  workspace: { name: "Your practice", firmClientId: null },
  start: n("start", "Your practice", "Existing contacts and stated goal", "Every route starts from what you want to happen and the people already in your contacts."),
  goal: n("goal", "Member's office", "Confirm appropriate contact or scheduling channel", "Where the routes lead: an office, a confirmed event, or an answer you can source."),
  routes: [
    {
      id: "A",
      name: "Possible introduction",
      linkLabel: "Potential link",
      nodes: [
        n("A1", "Firm contact", "Existing relationship?", "Your own contact records. Confirm this person can actually make an introduction."),
        n("A2", "Former coworker", "Documented overlap", "Staff job history is switched off. A shared employer would only ever be a possible overlap, not a relationship."),
      ],
      uncertainty: "A record in your contacts doesn't show how well you know each other.",
      nextAction: "Review the evidence and choose whether to request an introduction.",
    },
    {
      id: "B",
      name: "Direct office route",
      linkLabel: "Direct official",
      nodes: [
        n("B1", "Policy staff", "Current issue role", "Bills on the topic show which offices have a public record on it. The office confirms who covers the issue."),
        n("B2", "Office scheduler", "Published procedure", "The office's own website and its published meeting-request steps."),
      ],
      uncertainty: "Only the office can confirm who covers an issue and whether it will meet.",
      nextAction: "Follow the office's published meeting-request steps.",
    },
    {
      id: "C",
      name: "Public event route",
      linkLabel: "If available",
      nodes: [
        n("C1", "Official event", "Verify public access", "Committee meetings listed on Congress.gov that match the topic."),
        n("C2", "Event organizer", "Confirm date & venue", "The committee or office that posted the event confirms the date, room and access."),
      ],
      uncertainty: "A listing doesn't say who will attend.",
      nextAction: "Check the listing and confirm public access before you plan around it.",
    },
  ],
  limits: [],
  checkedAt: "",
};
