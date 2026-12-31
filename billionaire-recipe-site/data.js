const NIGHTS=[
 {
  "t": "Worth",
  "lines": [
   "My ideas are valuable.",
   "What I know can help someone.",
   "I have been growing this whole time.",
   "I am not behind. I am on my way.",
   "I can learn anything money asks me to learn.",
   "My work deserves to be paid well.",
   "I speak about my price with a calm voice.",
   "I am worth investing in."
  ],
  "move": "Write down three things people already ask you for help with."
 },
 {
  "t": "Calm",
  "lines": [
   "I can think about money and stay calm.",
   "I look at my numbers without fear.",
   "One bill is not my whole story.",
   "I have solved hard things before.",
   "I make my best choices when I am at peace.",
   "I am safe to have more than enough.",
   "Every small step I take still counts.",
   "Tonight, I put the worry down."
  ],
  "move": "Look at your bank balance once, calmly, and write the number down."
 },
 {
  "t": "Open eyes",
  "lines": [
   "I notice openings that I used to walk past.",
   "I am curious about what people need.",
   "A good idea can find me on an ordinary day.",
   "I ask the question, even when I feel shy.",
   "I listen well, and I hear opportunity.",
   "I say yes to the right things.",
   "I say no without guilt.",
   "Tomorrow, I will see something new."
  ],
  "move": "Ask one person what is hardest in their week. Listen for something you could solve."
 },
 {
  "t": "Receive",
  "lines": [
   "I am allowed to receive.",
   "I accept payment with a thank you, and no apology.",
   "I let people help me.",
   "Good things can come to me gently.",
   "I do not have to be exhausted to earn.",
   "Money is welcome in my life.",
   "I take good care of what comes to me.",
   "I have room for more."
  ],
  "move": "Send one invoice, follow-up or price that you have been putting off."
 },
 {
  "t": "Keeper",
  "lines": [
   "I am a good keeper of money.",
   "I know where my money is going.",
   "I save a little, and I respect that little.",
   "I can wait for what I truly want.",
   "I spend on what matters to me.",
   "I am building something that lasts.",
   "My future self is glad I started.",
   "Steady is a kind of rich."
  ],
  "move": "Move a small amount into savings, even if it is the price of a snack."
 },
 {
  "t": "Courage",
  "lines": [
   "I can be new at something, and still begin.",
   "I let myself be seen.",
   "A no does not make me smaller.",
   "I try, I learn, and I try again.",
   "I offer what I have with confidence.",
   "I finish the things that matter.",
   "I am braver than I was last year.",
   "I am ready for a bigger life."
  ],
  "move": "Offer your work to one new person."
 },
 {
  "t": "Becoming",
  "lines": [
   "I keep the promises I make to myself.",
   "I am becoming someone I trust with money.",
   "My mind is rich with ideas.",
   "I meet opportunity awake and prepared.",
   "I earn well, I keep well, and I give well.",
   "Wealth feels natural to me.",
   "The people I love are better off because I grew.",
   "I wake up as the person I practised being."
  ],
  "move": "Read your seven notes and choose one habit to keep."
 },
 {
  "t": "Daily practice",
  "lines": [
   "I can receive money and feel safe.",
   "I can keep money and feel safe.",
   "Having enough is allowed to feel ordinary.",
   "I let go of the belief that money must hurt.",
   "I let go of struggle as proof that I am good.",
   "I let go of the guilt I carry for wanting more.",
   "I thank the old me, who got me this far.",
   "I am open to a new way of living with money.",
   "I am learning to be at ease with wealth.",
   "Today, I will act like someone I trust."
  ],
  "move": "Notice one moment today when you felt at ease with money."
 }
];
const CUES={"w1": {"cues": [[2.0, "s", "Welcome to night one."], [6.81, "s", "Let your shoulders drop. Let your jaw go soft."], [13.2, "s", "Breathe in slowly. And breathe all the way out."], [19.43, "s", "Say each line after me, out loud or in your mind."], [27.21, "r1", 0], [33.47, "r1", 1], [39.27, "r1", 2], [46.35, "r1", 3], [54.81, "r1", 4], [63.28, "r1", 5], [70.78, "r1", 6], [79.02, "r1", 7], [87.11, "r2", 0], [94.09, "r2", 1], [100.85, "r2", 2], [108.22, "r2", 3], [116.22, "r2", 4], [124.23, "r2", 5], [131.79, "r2", 6], [139.69, "r2", 7], [146.59, "c", "That is enough for tonight."], [151.39, "c", "You did well today. Sleep now. Goodnight."]], "r2": 87.11, "close": 146.59, "len": 157.68}, "w2": {"cues": [[2.0, "s", "Welcome to night two."], [6.76, "s", "Unclench your hands. Let the bed hold your weight."], [12.97, "s", "Breathe in through your nose. And let it go."], [18.68, "s", "Nothing needs solving tonight. Just say each line after me."], [26.9, "r1", 0], [34.91, "r1", 1], [41.99, "r1", 2], [49.3, "r1", 3], [56.61, "r1", 4], [64.99, "r1", 5], [71.83, "r1", 6], [79.71, "r1", 7], [88.57, "r2", 0], [96.36, "r2", 1], [103.72, "r2", 2], [111.19, "r2", 3], [118.66, "r2", 4], [126.63, "r2", 5], [133.88, "r2", 6], [141.62, "r2", 7], [148.87, "c", "The worry can wait outside the door."], [154.23, "c", "Rest is part of the work. Goodnight."]], "r2": 88.57, "close": 148.87, "len": 160.0}, "w3": {"cues": [[2.0, "s", "Welcome to night three."], [6.79, "s", "Close your eyes, and rest the space between them."], [12.83, "s", "Breathe in. And breathe out, a little longer."], [18.59, "s", "Say each line after me, slowly."], [25.03, "r1", 0], [34.24, "r1", 1], [41.77, "r1", 2], [51.44, "r1", 3], [60.78, "r1", 4], [69.21, "r1", 5], [75.71, "r1", 6], [81.81, "r1", 7], [91.13, "r2", 0], [99.48, "r2", 1], [107.05, "r2", 2], [115.62, "r2", 3], [124.03, "r2", 4], [132.02, "r2", 5], [139.12, "r2", 6], [146.02, "r2", 7], [153.49, "c", "Let your mind go quiet now."], [158.5, "c", "It will keep looking while you rest. Goodnight."]], "r2": 91.13, "close": 153.49, "len": 164.62}, "w4": {"cues": [[2.0, "s", "Welcome to night four."], [6.8, "s", "Turn your palms up, just for a moment."], [12.33, "s", "Breathe in, and take the air as a gift. Then let it go."], [19.15, "s", "Say each line after me."], [25.02, "r1", 0], [30.78, "r1", 1], [41.26, "r1", 2], [47.2, "r1", 3], [54.38, "r1", 4], [62.02, "r1", 5], [68.9, "r1", 6], [76.35, "r1", 7], [83.81, "r2", 0], [90.56, "r2", 1], [99.51, "r2", 2], [106.34, "r2", 3], [113.75, "r2", 4], [121.37, "r2", 5], [128.64, "r2", 6], [136.17, "r2", 7], [142.79, "c", "Your hands are open. Your heart is steady."], [148.88, "c", "There is nothing left to do. Goodnight."]], "r2": 83.81, "close": 142.79, "len": 154.76}, "w5": {"cues": [[2.0, "s", "Welcome to night five."], [6.78, "s", "Feel your breath move, low in your belly."], [12.45, "s", "In, slowly. And out, slowly."], [18.05, "s", "Say each line after me."], [23.92, "r1", 0], [30.45, "r1", 1], [37.22, "r1", 2], [45.57, "r1", 3], [52.47, "r1", 4], [58.77, "r1", 5], [65.95, "r1", 6], [73.98, "r1", 7], [82.14, "r2", 0], [89.24, "r2", 1], [96.46, "r2", 2], [104.42, "r2", 3], [111.69, "r2", 4], [118.69, "r2", 5], [126.1, "r2", 6], [133.91, "r2", 7], [140.84, "c", "What you build slowly, stays."], [145.88, "c", "Let the day go now. Goodnight."]], "r2": 82.14, "close": 140.84, "len": 151.19}, "w6": {"cues": [[2.0, "s", "Welcome to night six."], [6.77, "s", "Let your forehead smooth out. Let your tongue rest."], [12.83, "s", "Breathe in courage. Breathe out the day."], [18.55, "s", "Say each line after me."], [24.42, "r1", 0], [32.48, "r1", 1], [38.2, "r1", 2], [44.9, "r1", 3], [53.3, "r1", 4], [60.76, "r1", 5], [67.26, "r1", 6], [74.44, "r1", 7], [83.12, "r2", 0], [90.94, "r2", 1], [97.67, "r2", 2], [104.85, "r2", 3], [112.83, "r2", 4], [120.37, "r2", 5], [127.47, "r2", 6], [134.87, "r2", 7], [142.05, "c", "You have been brave enough for one day."], [147.41, "c", "Now be still. Goodnight."]], "r2": 83.12, "close": 142.05, "len": 152.54}, "w7": {"cues": [[2.0, "s", "Welcome to night seven."], [6.84, "s", "You came back, night after night. Feel that."], [12.83, "s", "Breathe in. And breathe all the way out."], [18.47, "s", "Say each line after me, one more time."], [25.51, "r1", 0], [33.76, "r1", 1], [42.38, "r1", 2], [49.48, "r1", 3], [57.29, "r1", 4], [65.97, "r1", 5], [72.46, "r1", 6], [82.3, "r1", 7], [93.33, "r2", 0], [101.24, "r2", 1], [109.32, "r2", 2], [116.69, "r2", 3], [124.39, "r2", 4], [132.5, "r2", 5], [139.59, "r2", 6], [148.23, "r2", 7], [156.5, "c", "Seven nights. You did that."], [161.57, "c", "In the morning, look at what has changed in you. Goodnight."]], "r2": 93.33, "close": 156.5, "len": 168.49}, "w8": {"cues": [[1.0, "s", "Welcome to your daily practice."], [5.41, "s", "Sit or stand tall. Put one hand on your chest."], [11.53, "s", "Breathe in, two, three, four."], [15.89, "s", "And breathe out, two, three, four, five, six."], [21.65, "s", "Say each line after me. Notice how your body answers."], [28.3, "s", "I can receive money and feel safe."], [35.09, "s", "I can keep money and feel safe."], [41.43, "s", "Having enough is allowed to feel ordinary."], [49.21, "s", "Pause here. Breathe in slowly."], [55.81, "s", "And let it all the way out."], [62.76, "s", "I let go of the belief that money must hurt."], [70.37, "s", "I let go of struggle as proof that I am good."], [77.75, "s", "I let go of the guilt I carry for wanting more."], [86.08, "s", "I thank the old me, who got me this far."], [93.86, "s", "Breathe in. Make some room."], [100.12, "s", "And breathe out."], [106.18, "s", "I am open to a new way of living with money."], [114.03, "s", "I am learning to be at ease with wealth."], [120.89, "s", "Today, I will act like someone I trust."], [128.09, "s", "Now go quiet, and scan your body."], [135.45, "s", "Is your chest tight, or is it open?"], [145.7, "s", "Is your stomach holding on, or letting go?"], [156.21, "s", "Whatever you feel is fine. Just notice it."], [165.92, "s", "Take that steadiness into your day."]], "r2": 165.92, "close": 165.92, "len": 170.98}, "m1": {"cues": [[2.0, "s", "Welcome to night one."], [6.87, "s", "Let your shoulders drop. Let your jaw go soft."], [13.76, "s", "Breathe in slowly. And breathe all the way out."], [20.51, "s", "Say each line after me, out loud or in your mind."], [28.7, "r1", 0], [35.56, "r1", 1], [42.34, "r1", 2], [49.88, "r1", 3], [59.23, "r1", 4], [68.58, "r1", 5], [76.55, "r1", 6], [85.99, "r1", 7], [94.84, "r2", 0], [102.1, "r2", 1], [109.33, "r2", 2], [116.9, "r2", 3], [125.32, "r2", 4], [133.74, "r2", 5], [141.52, "r2", 6], [149.98, "r2", 7], [157.24, "c", "That is enough for tonight."], [162.09, "c", "You did well today. Sleep now. Goodnight."]], "r2": 94.84, "close": 157.24, "len": 168.41}, "m2": {"cues": [[2.0, "s", "Welcome to night two."], [6.9, "s", "Unclench your hands. Let the bed hold your weight."], [13.79, "s", "Breathe in through your nose. And let it go."], [20.01, "s", "Nothing needs solving tonight. Just say each line after me."], [28.62, "r1", 0], [37.19, "r1", 1], [45.11, "r1", 2], [53.13, "r1", 3], [61.0, "r1", 4], [69.95, "r1", 5], [77.47, "r1", 6], [85.97, "r1", 7], [95.04, "r2", 0], [103.09, "r2", 1], [110.85, "r2", 2], [118.65, "r2", 3], [126.38, "r2", 4], [134.61, "r2", 5], [142.18, "r2", 6], [150.2, "r2", 7], [157.56, "c", "The worry can wait outside the door."], [163.25, "c", "Rest is part of the work. Goodnight."]], "r2": 95.04, "close": 157.56, "len": 169.31}, "m3": {"cues": [[2.0, "s", "Welcome to night three."], [6.87, "s", "Close your eyes, and rest the space between them."], [13.4, "s", "Breathe in. And breathe out, a little longer."], [19.52, "s", "Say each line after me, slowly."], [26.09, "r1", 0], [35.93, "r1", 1], [44.78, "r1", 2], [55.19, "r1", 3], [65.67, "r1", 4], [74.81, "r1", 5], [82.22, "r1", 6], [89.08, "r1", 7], [98.77, "r2", 0], [107.41, "r2", 1], [115.6, "r2", 2], [124.51, "r2", 3], [133.45, "r2", 4], [141.78, "r2", 5], [149.29, "r2", 6], [156.55, "r2", 7], [164.2, "c", "Let your mind go quiet now."], [169.58, "c", "It will keep looking while you rest. Goodnight."]], "r2": 98.77, "close": 164.2, "len": 175.98}, "m4": {"cues": [[2.0, "s", "Welcome to night four."], [6.85, "s", "Turn your palms up, just for a moment."], [12.59, "s", "Breathe in, and take the air as a gift. Then let it go."], [19.97, "s", "Say each line after me."], [26.12, "r1", 0], [32.51, "r1", 1], [44.25, "r1", 2], [50.59, "r1", 3], [58.59, "r1", 4], [66.99, "r1", 5], [74.51, "r1", 6], [82.73, "r1", 7], [90.72, "r2", 0], [97.76, "r2", 1], [107.29, "r2", 2], [114.3, "r2", 3], [122.1, "r2", 4], [130.07, "r2", 5], [137.64, "r2", 6], [145.53, "r2", 7], [152.39, "c", "Your hands are open. Your heart is steady."], [158.98, "c", "There is nothing left to do. Goodnight."]], "r2": 90.72, "close": 152.39, "len": 165.1}, "m5": {"cues": [[2.0, "s", "Welcome to night five."], [6.96, "s", "Feel your breath move, low in your belly."], [13.03, "s", "In, slowly. And out, slowly."], [18.86, "s", "Say each line after me."], [25.01, "r1", 0], [31.95, "r1", 1], [39.51, "r1", 2], [48.83, "r1", 3], [56.67, "r1", 4], [63.85, "r1", 5], [71.36, "r1", 6], [80.28, "r1", 7], [88.8, "r2", 0], [96.1, "r2", 1], [103.69, "r2", 2], [112.09, "r2", 3], [119.81, "r2", 4], [127.22, "r2", 5], [134.78, "r2", 6], [143.0, "r2", 7], [150.1, "c", "What you build slowly, stays."], [155.39, "c", "Let the day go now. Goodnight."]], "r2": 88.8, "close": 150.1, "len": 161.01}, "m6": {"cues": [[2.0, "s", "Welcome to night six."], [6.85, "s", "Let your forehead smooth out. Let your tongue rest."], [13.58, "s", "Breathe in courage. Breathe out the day."], [19.66, "s", "Say each line after me."], [25.8, "r1", 0], [34.86, "r1", 1], [41.31, "r1", 2], [48.73, "r1", 3], [57.51, "r1", 4], [65.53, "r1", 5], [72.82, "r1", 6], [81.02, "r1", 7], [90.22, "r2", 0], [98.51, "r2", 1], [105.57, "r2", 2], [113.09, "r2", 3], [121.25, "r2", 4], [129.05, "r2", 5], [136.51, "r2", 6], [144.39, "r2", 7], [151.81, "c", "You have been brave enough for one day."], [157.42, "c", "Now be still. Goodnight."]], "r2": 90.22, "close": 151.81, "len": 162.54}, "m7": {"cues": [[2.0, "s", "Welcome to night seven."], [6.93, "s", "You came back, night after night. Feel that."], [13.07, "s", "Breathe in. And breathe all the way out."], [19.02, "s", "Say each line after me, one more time."], [26.39, "r1", 0], [35.68, "r1", 1], [45.28, "r1", 2], [53.02, "r1", 3], [61.78, "r1", 4], [71.42, "r1", 5], [78.73, "r1", 6], [89.83, "r1", 7], [101.73, "r2", 0], [110.12, "r2", 1], [118.66, "r2", 2], [126.33, "r2", 3], [134.47, "r2", 4], [143.03, "r2", 5], [150.5, "r2", 6], [159.73, "r2", 7], [168.4, "c", "Seven nights. You did that."], [173.66, "c", "In the morning, look at what has changed in you. Goodnight."]], "r2": 101.73, "close": 168.4, "len": 180.88}, "m8": {"cues": [[1.0, "s", "Welcome to your daily practice."], [5.62, "s", "Sit or stand tall. Put one hand on your chest."], [12.13, "s", "Breathe in, two, three, four."], [16.57, "s", "And breathe out, two, three, four, five, six."], [22.71, "s", "Say each line after me. Notice how your body answers."], [29.9, "s", "I can receive money and feel safe."], [37.26, "s", "I can keep money and feel safe."], [44.26, "s", "Having enough is allowed to feel ordinary."], [52.86, "s", "Pause here. Breathe in slowly."], [59.51, "s", "And let it all the way out."], [66.8, "s", "I let go of the belief that money must hurt."], [75.06, "s", "I let go of struggle as proof that I am good."], [83.45, "s", "I let go of the guilt I carry for wanting more."], [92.64, "s", "I thank the old me, who got me this far."], [101.53, "s", "Breathe in. Make some room."], [107.93, "s", "And breathe out."], [114.16, "s", "I am open to a new way of living with money."], [122.76, "s", "I am learning to be at ease with wealth."], [130.43, "s", "Today, I will act like someone I trust."], [138.32, "s", "Now go quiet, and scan your body."], [145.84, "s", "Is your chest tight, or is it open?"], [156.44, "s", "Is your stomach holding on, or letting go?"], [167.3, "s", "Whatever you feel is fine. Just notice it."], [177.51, "s", "Take that steadiness into your day."]], "r2": 177.51, "close": 177.51, "len": 182.79}};
