import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { listEvents, createEvent } from "../controller/calendar.controller.js";

export const listEventsTool = tool(
  async ({ timeMin, timeMax }) => {
    const events = await listEvents(timeMin, timeMax);
    return JSON.stringify(events);
  },
  {
    name: "list_calendar_events",
    description:
      "List the user's Google Calendar events between two times. Use this to see what is scheduled or to check if a time slot is free.",
    schema: z.object({
      timeMin: z
        .string()
        .describe("Start time, ISO 8601 with offset, e.g. 2026-12-05T00:00:00+05:30"),
      timeMax: z
        .string()
        .describe("End time, ISO 8601 with offset, e.g. 2026-12-05T23:59:59+05:30"),
    }),
  }
);

export const createEventTool = tool(
  async ({ title, start, end, description }) => {
    const event = await createEvent({ title, start, end, description });
    return JSON.stringify(event);
  },
  {
    name: "create_calendar_event",
    description:
      "A meaningful event title. Generate one based on the user's request if not provided.",
    schema: z.object({
      title: z.string().describe("Event title"),
      start: z.string().describe("Start time, ISO 8601 with offset, e.g. 2026-12-05T18:00:00+05:30"),
      end: z.string().describe("End time, ISO 8601 with offset"),
      description: z.string().optional().describe("Optional notes"),
    }),
  }
);