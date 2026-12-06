import type { Tour } from '../types';

/** Automated webinars: video at the scheduled time, registration, attendee room, reminders and analytics. */
export const WEBINAR_TOURS: Tour[] = [
  {
    id: 'webinars',
    title: "Webinars: automated sign-ups and sales",
    summary: "Play a video at the scheduled time, collect sign-ups, send reminders, show questions and an offer – and see who attended and for how long.",
    icon: 'webinar',
    group: 'marketing',
    perm: 'funnels',
    minutes: 8,
    routes: ['webinars'],
    keywords: 'webinar automated evergreen schedule registration reminder recording replay room waiting room offer poll questions attendance attendees sales video',
    learned: ['Set up a video webinar and label it accurately as automated', 'Schedule fixed sessions, one-off sessions, just-in-time starts, instant starts and blocked dates', 'Create a registration page, confirmation and e-mail or SMS reminders', 'Add questions, polls and an offer with a real deadline in the room', 'Read attendance, watch time, drop-off, clicks and revenue analytics'],
    docs: { label: "Webinars", file: 'webinars' },
    steps: [
      { title: "Webinars", route: 'webinars', target: 'nav-webinars', text: 'Set up **automated webinars** here: the video plays at the scheduled time for all registrants at once. The room is always labelled “Automated webinar” and never claims to be live.' },
      { title: 'Open a webinar', target: 'webinars-list', kind: 'navigate', to: 'webinars/', do: 'Click a **webinar**, or create one with “New webinar.”', optional: true, missing: 'No webinar yet? Create one with “New webinar” and open it to continue the tour.', text: 'The list shows each status, next session, registrations and attendees. New webinars are private drafts.' },
      { title: 'The video', target: 'webinar-source', optional: true, text: 'Upload a file, link to an MP4 or HLS stream, or choose YouTube, Vimeo or a video from Video Studio. Uploaded files keep playback most accurate: late arrivals join at the current point, and skipping ahead is disabled.' },
      { title: "Publish", target: 'webinar-publish', optional: true, text: 'You can publish the webinar once it has a video, a duration and at least one session. Any missing requirements appear above the tabs.' },
      { title: "Appointments", target: 'tab-schedule', kind: 'click', do: 'Click **Schedule**.', optional: true, text: 'Set when the webinar starts here.' },
      { title: 'When does it start?', target: 'webinar-schedule', optional: true, text: 'Choose recurring days and times, one-off sessions, “Just in time” (the next session starts in a few minutes) or “Start now.” Add blocked dates and an optional seat limit. Visitors see times in their own time zone.' },
      { title: 'Registration', target: 'tab-registration', kind: 'click', do: 'Click **Registration**.', optional: true, text: 'Use the registration page as your link, or embed it in a funnel page.' },
      { title: 'Registration page and consent', target: 'webinar-registration', optional: true, text: 'Collect a name and e-mail, optionally a phone number, and consent. Registration creates the contact, applies tags and starts automations. Registrants receive a personal link and calendar file by e-mail.' },
      { title: 'Room and offer', target: 'tab-room', kind: 'click', do: 'Click **Room & offer**.', optional: true, text: 'Configure everything viewers see in the room.' },
      { title: 'The room', target: 'webinar-room', optional: true, text: 'Questions go to the inbox (Conversations). A viewer counter and automated chat messages are off by default. If enabled, the counter shows the real attendance and every automated message is labelled “Automated message.”' },
      { title: 'Offer with a real deadline', target: 'webinar-offer', optional: true, text: 'A button to a product, form or link appears at the chosen time. The deadline is real: after it passes, the button stops working for everyone. Clicks and subsequent purchases appear in analytics.' },
      { title: 'Reminders', target: 'tab-reminders', kind: 'click', do: 'Click **Reminders**.', optional: true, text: 'Set the confirmation and reminders sent before the session.' },
      { title: 'Confirmation and reminders', target: 'webinar-reminders', optional: true, text: 'By default, send reminders 24 hours, 1 hour and 15 minutes before the session and at its start by e-mail, with optional SMS. Each reminder is sent once, never for a time before registration, and quiet hours are respected.' },
      { title: "Analytics", target: 'tab-stats', kind: 'click', do: 'Click **Analytics**.', optional: true, text: 'See metrics for the webinar and each session.' },
      { title: 'What the numbers show', target: 'webinar-stats', optional: true, text: 'Registrations, attendance rate, average watch time, drop-off curve, offer clicks, purchases and revenue. Each attendee’s watch time also appears in the contact timeline, so automations can react (for example, “Missed webinar” or “Watched at least 50%”).' },
    ],
  },
];
