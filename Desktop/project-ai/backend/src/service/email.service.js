import { tool } from '@langchain/core/tools';
import { Resend } from 'resend'
import  {z,  email } from 'zod';

import { google } from "googleapis";
import { oauth2Client } from '../utils/googleClient.js'



const resend = new Resend(process.env.RESEND_GMAIL_API)

const fromEmail = `noreply@shubhamsah.com.np`




const emailResend = async (to, subject, html) => {
    const { data, error } = await resend.emails.send({
        from: fromEmail,
        to,
        subject,
        html
    });
    if (error) {
        return console.error({ error });
    }
    console.log({ data });

}

const emailTool = tool(
    async ({ to, subject, html }) => {
        console.log("to, subject, html:- ",to, subject, html)
        try {
            const result = await emailResend(to, subject, html)
            return result
        }
        catch (err) {
            console.log("email not send :", err.message)
           throw new Error("some thing went wrong, enail not send ")
        }
    }, {
    name: "send_email",
    description: "Send an email to a specified recipient with a subject and message body. Generate a suitable subject and professional email content based on the user's instructions if not provided. Confirm recipient details and obtain user approval before sending.",
    schema:z.object({
        to:z.string().describe("enter the receiver email Invalid `to` field. The email address needs to follow the `email@example.com` or `Name <email@example.com>` format. "),
        subject:z.string().describe("enter a small subject realted to content , if its not given retrieve meaning full subject from content , keep it small"),
        html:z.string().describe("make a good html and some color ful backgrounf but minimal , make its like not look like spam ")
    })
})


const gmail = google.gmail({ version: "v1", auth: oauth2Client });

// Remove line breaks so nobody can sneak extra email headers into a field
const clean = (text) => String(text).replace(/[\r\n]+/g, " ");

// 1. READ: list emails (optionally filtered by a Gmail search query)
export async function listEmails({ query = "", maxResults = 5 } = {}) {
  const list = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults,
  });

  const messages = list.data.messages || [];

  // The list only gives ids, so fetch the details of each email
  return Promise.all(
    messages.map(async (m) => {
      const res = await gmail.users.messages.get({
        userId: "me",
        id: m.id,
        format: "metadata",
        metadataHeaders: ["From", "Subject", "Date"],
      });

      const headers = res.data.payload.headers;
      const getHeader = (name) =>
        headers.find((h) => h.name === name)?.value || "";

      return {
        id: m.id,
        from: getHeader("From"),
        subject: getHeader("Subject"),
        date: getHeader("Date"),
        snippet: res.data.snippet,
      };
    })
  );
}

// 2. SEND: send a plain-text email
export async function sendEmail({ to, subject, body }) {
  const message = [
    `To: ${clean(to)}`,
    `Subject: =?UTF-8?B?${Buffer.from(clean(subject)).toString("base64")}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    body,
  ].join("\r\n");

  // Gmail wants the whole email as one base64url string
  const raw = Buffer.from(message).toString("base64url");

  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw },
  });

  return { id: res.data.id, threadId: res.data.threadId };
}

export const listEmailsTool = tool(
  async ({ query, maxResults }) => {
    const emails = await listEmails({ query, maxResults });
    return JSON.stringify(emails);
  },
  {
    name: "list_emails",
    description:
      "Read the user's recent Gmail emails. Returns sender, subject, date and a short preview. Use this when the user asks to check, find or summarize their emails.",
    schema: z.object({
      query: z
        .string()
        .optional()
        .describe(
          "Gmail search query. Examples: 'is:unread', 'from:name@gmail.com', 'newer_than:1d', 'subject:invoice'. Leave empty for the latest emails."
        ),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(10)
        .optional()
        .describe("How many emails to return. Default 5, maximum 10."),
    }),
  }
);

export const sendEmailTool = tool(
  async ({ to, subject, body }) => {
    const result = await sendEmail({ to, subject, body });
    return JSON.stringify(result);
  },
  {
    name: "send_email",
    description:
      "Send a plain-text email from the user's Gmail. Use this only when the user clearly asks to send an email and has given or confirmed the recipient and content.",
    schema: z.object({
      to: z.string().email().describe("Recipient email address"),
      subject: z.string().describe("Email subject line"),
      body: z.string().describe("Email body, plain text"),
    }),
  }
);
export default emailTool;