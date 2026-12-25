/** What each occupation is like to play, grouped for browsing. Names match JOBS in skills.ts. */
export const JOB_GROUPS: Record<string, Record<string, string>> = {
  "Books and learning": {
    Antiquarian: "Collects, dates and deals in old things. Knows what an odd relic is worth, and who wants it.",
    Archaeologist: "Digs up the past, sometimes parts that were buried on purpose. At home in ruins and archives.",
    Author: "Writes for a living, researches for the story, and notices what people leave unsaid.",
    Librarian: "Finds any fact on any shelf. The best friend an investigation can have.",
    Parapsychologist: "Studies hauntings and psychic claims with a camera and an open mind.",
    Professor: "An expert with a university behind them. Four free skill choices, so shape the subject yourself.",
  },
  "Asking questions": {
    Journalist: "Chases stories, talks to anyone, and gets it all on film.",
    Lawyer: "Argues, persuades and knows which rules bend. Useful when the police turn up.",
    "Police Detective": "Reads scenes and suspects, with a badge to open doors.",
    "Police Officer": "Walks the beat. First on the scene, and steady in a fight.",
    "Private Investigator": "Watches people, digs through records and works outside the rules when it pays.",
  },
  "Healing and faith": {
    Clergy: "A priest or minister. People confide in them, and churches keep long records.",
    "Doctor of Medicine": "Keeps the others alive, and can tell what killed the ones who aren't.",
    Missionary: "Carries faith and practical help to far-off places. Handy at a bit of everything.",
    Nurse: "Calm hands and sharp eyes. Notices what patients and doctors miss.",
    Zealot: "Lives for a cause, and will talk, hide or push to serve it.",
  },
  "Stage and society": {
    Artist: "Paints, sculpts or composes, and sees the world a little too clearly.",
    Athlete: "Runs, climbs, swims and hits harder than anyone else in the group.",
    Dilettante: "Rich, idle and curious. Money solves many problems, though not the worst ones.",
    Entertainer: "Actor, singer or comic. Charms a room and slips into any role.",
    Musician: "Plays for a living and hears what others don't. Four free skill choices.",
  },
  "Hands and machines": {
    Engineer: "Builds, fixes and understands machines, and can improvise with what's there.",
    Farmer: "Knows the land, its animals and its weather. Tough, practical and good with engines.",
    Pilot: "Flies aircraft and keeps them flying. Gets the group where no road goes.",
  },
  "Trouble and travel": {
    Criminal: "Burglar, forger, thug or cheat. You pick the four criminal skills.",
    Drifter: "No fixed home and few possessions. Gets by unnoticed and hears everything.",
    Explorer: "Funds and leads expeditions into places with no maps.",
    "Military Officer": "Leads soldiers. Used to command, planning and hard country.",
    Soldier: "Trained to shoot, fight, hide and survive.",
    "Tribe Member": "Raised close to the land and its old stories. Hears and spots danger others walk into.",
  },
};
