// Netlify starts this function by itself for every verified form submission (event "submission-created").
// Inquiries from the Music Production form are mailed via Resend (netlify/lib/inquiry.mjs); other forms are ignored.
// The submission itself stays stored in Netlify Forms either way.
import { notifyInquiry } from "../lib/inquiry.mjs";

export const handler = async (event) => {
  try {
    const { payload } = JSON.parse(event?.body || "{}");
    await notifyInquiry(payload);
  } catch (err) {
    console.error("submission-created:", err);
  }
  return { statusCode: 200 };
};
