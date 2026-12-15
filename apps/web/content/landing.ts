/** Public landing copy. Claims match the product as of 14 Dec 2026. */

export const landing = {
  meta: {
    title: "Mini CRM — shared WhatsApp inbox for small teams",
    description:
      "One WhatsApp number for a team of 2–5. See who still needs a reply, who owns the lead, and which follow-ups are due today.",
    ogTitle: "Mini CRM",
    ogDescription: "A shared WhatsApp inbox and a daily work list for small teams.",
  },
  signIn: "Sign in",
  skip: "Skip to content",
  loginLink: "What Mini CRM does",
  hero: {
    headline: "Don't lose a WhatsApp lead between teammates.",
    subhead:
      "For a team of 2–5 answering one WhatsApp business number. Same chats, a named owner, and a list of what is due today.",
    primary: "Get early access",
    secondary: "See how it works",
  },
  problem: {
    heading: "The lead is on one phone. The team is not.",
    moments: [
      {
        title: "Two people reply to the same customer.",
        body: "Both have the business WhatsApp on their phone. Neither can see the other person's answer.",
      },
      {
        title: "They said Thursday. Thursday passed.",
        body: "The promise was in a chat bubble, not on a list with a name next to it.",
      },
      {
        title: "A new enquiry sat there over lunch.",
        body: "It arrived on the shared number, and nobody had been given that chat.",
      },
    ],
  },
  how: {
    heading: "Three steps. The owner connects the number.",
    steps: [
      {
        title: "The owner connects your WhatsApp business number.",
        body: "They do this from the Team page, through Meta's Cloud API. There is one number for the whole team.",
      },
      {
        title: "The team signs in.",
        body: "The owner invites each person by email. They get a sign-in email, then join the team. Everyone gets the same inbox for that number.",
      },
      {
        title: "Work the list.",
        body: "Due follow-ups, chats waiting on a reply, new leads with no owner, and In Talks contacts quiet for 3 days.",
      },
    ],
  },
  features: {
    heading: "What you open each morning.",
    items: [
      {
        title: "One inbox for the business number.",
        body: "Everyone sees every conversation. \"Needs reply\" keeps the chats where the customer spoke last. You answer in the browser; the message goes out from that number. A message you send shows Sent, then Delivered or Read, or Failed with the reason. New messages show up while the inbox is open. Photos, videos, voice notes, and files they send can be opened in the thread. A photo, voice note, or file can also be read on the screen. A suggested detail or note is saved only when you accept it. You can reply in text for 24 hours after they last wrote. After that, the chat asks for a template the owner synced from the Team page. Templates are created in WhatsApp Manager. You send one contact at a time.",
      },
      {
        title: "Home is the work, not a report.",
        body: "Follow-ups due or overdue, conversations waiting on a reply, new leads with no owner, and In Talks contacts with no activity for 3 days. A due reminder can be marked done there. A guide walks that work one person at a time, and the same note sits on their chat. Opening the chat, saving a reminder, or taking the lead is a click. Nothing is sent until you send it.",
      },
      {
        title: "A name next to every lead.",
        body: "Assign a teammate, or leave it unassigned and filter those out. Stages are New, In Talks, Won, and Lost. Moving someone to Won or Lost asks why, and skipping leaves “No reason given”. The change stays on the contact and in the chat. Filter by stage, assignee, or tag. Search also finds a note or a detail saved from a document. A suggestion can offer one stage change and one tag. It is applied only when you accept it, and Won or Lost still asks why. The list can be downloaded as a spreadsheet, including that reason. A sheet can add people by name and phone, and can set the stage, owner, and tags. A photo of a register or of visiting cards, a messy spreadsheet, or a WhatsApp chat export can be reviewed and then added. A number already on the team is left as it is. Nothing is messaged.",
      },
      {
        title: "A note in the thread, not in a side chat.",
        body: "The note sits on the same timeline as the WhatsApp messages. The next person sees what was promised without asking. A summary can be saved as one of those notes.",
      },
      {
        title: "A draft you can throw away.",
        body: "On the open chat, draft a reply into the composer, read a short handoff summary, or accept a suggested reminder. On Knowledge, the owner uploads a price list or a policy. Anyone on the team can ask a question there, and the answer names the file and page. A draft that uses one of those documents shows the same. If the documents do not cover the question, the draft leaves a visible blank instead of guessing. A suggested reply from a document becomes a quick reply only when the owner adds it. The customer gets a message only when you send one.",
      },
      {
        title: "A reminder with a time, and a reply you can reuse.",
        body: "Any teammate can set a follow-up with a due time and an assignee. The owner saves quick replies. Anyone can insert one before sending. When a saved reply fits the latest message, it can be put in the composer. You still send it.",
      },
    ],
  },
  ai: {
    heading: "It drafts. You send.",
    intro:
      "On the open chat, assists read that thread, its notes, a file the customer sent, and documents the team uploaded. On the home list, a guide walks one person at a time and stays with you in the chat.",
    items: [
      {
        title: "Draft a reply.",
        body: "The text lands in the composer, in the customer's language. When it uses a fact from an uploaded document, the file and page sit under the draft. A question those documents do not cover stays as a visible blank. You edit it. You send it.",
      },
      {
        title: "Summarize for the next person.",
        body: "A few sentences in English: what they want, what you already promised, what is still open. It stays on the screen until you save it as a note.",
      },
      {
        title: "Suggest one follow-up.",
        body: "Only when the chat mentions a time to continue. Accepting it saves a normal reminder for you. Dismissing it saves nothing.",
      },
      {
        title: "Read a photo, voice note, or file.",
        body: "A short description sits next to the file. You can mark it as an ID, a medical document, or a business document. It can suggest details for the contact, using the business type the owner set on Team, and each one is saved only when you accept it. Those details stay on the contact, with the file and page. An ID document offers no numbers, only a note that an ID was received. A medical document is marked not medical advice and is not used in a draft. A video is played, not read.",
      },
      {
        title: "Suggest a stage and a tag.",
        body: "One stage move and one tag, only when the thread supports them. Accepting applies the usual change. Dismissing saves nothing.",
      },
      {
        title: "Offer a saved quick reply.",
        body: "When one of the team's replies fits the latest message, it lands in the composer. You edit it. You send it.",
      },
      {
        title: "A guide through the list.",
        body: "On the home list, one person at a time: who, why, and the next click. The same note sits on their chat until you reply, save the reminder, take the lead, or skip. Nothing is sent until you send it.",
      },
    ],
    close: "Nothing is sent to the customer from these buttons. A note, a detail, a reminder, a stage, a tag, or an owner is saved only when you accept it.",
  },
  comparison: {
    heading: "Compared with what you use now.",
    columns: ["WhatsApp Business app on one phone", "Big CRM", "Mini CRM"] as const,
    rows: [
      {
        feature: "Whole team sees every chat",
        cells: ["shared phone only", "via add-ons", "Yes"] as const,
      },
      {
        feature: "Named owner per lead",
        cells: ["No", "Yes", "Yes"] as const,
      },
      {
        feature: "Follow-up reminders with a due time",
        cells: ["No", "Yes", "Yes"] as const,
      },
      {
        feature: "Notes inside the chat thread",
        cells: ["No", "Usually separate", "Yes"] as const,
      },
      {
        feature: "Setup for a 3-person team",
        cells: ["Instant", "Weeks", "The owner connects the number"] as const,
      },
      {
        feature: "Images and documents",
        cells: ["Send and receive", "Send and receive", "Open what they send. Text replies."] as const,
      },
      {
        feature: "Answers from your own documents",
        cells: ["No", "Usually an add-on", "Yes, with the file and page"] as const,
      },
    ],
  },
  trust: {
    items: ["Owner and member roles", "Invite by email", "Each team sees only its own data"] as const,
  },
  teams: {
    heading: "Made for a handful of people on one number.",
    items: [
      {
        title: "Owner and member.",
        body: "The owner invites, removes members, saves quick replies, uploads documents, and sets a short business type. Members work the same inbox and the same contacts.",
      },
      {
        title: "Invite by the email they will sign up with.",
        body: "The owner invites by email. Mini CRM sends a sign-in email to that address. They join after they sign in.",
      },
      {
        title: "Your customers stay with your team.",
        body: "A person only sees a team they belong to.",
      },
    ],
  },
  faq: {
    heading: "Questions",
    items: [
      {
        question: "Do I need the WhatsApp Business API?",
        answer:
          "Yes. The owner connects the business number from the Team page. Replies go out through Meta's Cloud API.",
      },
      {
        question: "Can my whole team use one number?",
        answer:
          "Yes. One linked number, one inbox. Each person signs in with their own email. They do not share a phone with the WhatsApp Business app.",
      },
      {
        question: "Does the AI message customers on its own?",
        answer:
          "No. A draft sits in the composer until you send it. A summary, a detail from a document, a follow-up, a stage, a tag, a quick reply, or an owner is saved only after you accept it. The guide walks one person at a time and does not message anyone.",
      },
      {
        question: "Can I send images or documents?",
        answer:
          "You can open photos, videos, voice notes, and files a customer sends. You still send text. After 24 hours without a message from them, that text has to be a template Meta has approved.",
      },
      {
        question: "What happens to a document we upload?",
        answer:
          "It is sent to OpenAI to be read. A file on Knowledge is kept until the team deletes it. An import that has not been finished is kept until it is discarded, or for 7 days. A reading of a file a customer sent is not kept unless someone accepts it as a note or as a contact detail. The privacy page says this too.",
      },
      {
        question: "Is my data separate from other businesses?",
        answer:
          "Yes. You only see teams you belong to. The database enforces that with row-level security. An incoming WhatsApp event is stored only after its signature checks out.",
      },
      {
        question: "What does it cost?",
        answer:
          "There is no price yet. Early access is a setup conversation. The product does not take payment.",
      },
    ],
  },
  cta: {
    heading: "One number. One list. No lead left between phones.",
    subhead: "Tell us about the team that answers your WhatsApp. The owner connects the number from the Team page.",
  },
  form: {
    name: "Name",
    business: "Business",
    email: "Email",
    phone: "WhatsApp number",
    phoneHint: "Country code and number, digits only.",
    submit: "Get early access",
    pending: "Sending…",
    success: "Request received. We will contact you about setup.",
    errors: {
      name: "Enter your name.",
      business: "Enter the business name.",
      email: "Enter a valid email.",
      phone: "Enter a WhatsApp number with the country code, 8 to 15 digits.",
      save: "We could not save that request. Try again in a moment.",
    },
  },
  example: {
    caption: "Example of today's work list.",
    note: "Sample rows, not a real business.",
    title: "Today's Overview",
    subtitle: "Everything that needs the team's attention.",
    stats: [
      { label: "Due & overdue", value: "2", hint: "1 overdue", tone: "danger" as const },
      { label: "Waiting for reply", value: "2", hint: "Customer spoke last", tone: "emerald" as const },
      { label: "New & unassigned", value: "1", hint: "Needs an owner", tone: "sky" as const },
      { label: "Quiet in Talks", value: "1", hint: "No activity in 3+ days", tone: "amber" as const },
    ],
    dueTitle: "Due and overdue",
    due: [
      { name: "Meera Iyer", detail: "Send the Thursday appointment time", overdue: true },
      { name: "Rohan Shah", detail: "Confirm the evening batch", overdue: false },
    ],
    waitingTitle: "Waiting for a reply",
    waiting: [{ name: "Ananya Rao", detail: "Asked about a Saturday slot" }],
    unassignedTitle: "New and unassigned",
    unassigned: [{ name: "Kabir Menon", phone: "+919800011122", stage: "new" }],
    overdue: "Overdue",
    reply: "Reply",
  },
  footer: "Early access. No price yet.",
  privacy: "Privacy",
};
