import "dotenv/config";
import fs from "fs";
import { google } from "googleapis";

// 1. Create the Google client (your app's ID, secret, and redirect URL)
export const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const TOKEN_PATH = "./tokens.json";

// 2. On server start, load the saved key (if you already logged in before)
if (fs.existsSync(TOKEN_PATH)) {
  oauth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8")));
}

// 3. When Google refreshes the access token, save the new one
oauth2Client.on("tokens", (tokens) => {
  const old = fs.existsSync(TOKEN_PATH)
    ? JSON.parse(fs.readFileSync(TOKEN_PATH, "utf-8"))
    : {};
  fs.writeFileSync(TOKEN_PATH, JSON.stringify({ ...old, ...tokens }));
});

// 4. Called once after login, to use + save the tokens
export const saveTokens = (tokens) => {
  oauth2Client.setCredentials(tokens);
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
};