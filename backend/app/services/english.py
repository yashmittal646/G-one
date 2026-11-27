"""English learning for the child window: word of the day, learned words, and a glossary of lesson words.

Children whose home language is not English get each word's meaning in their language. Translations are
hand-written (a 4B local model is unreliable in Kannada/Tamil/Telugu script) - have a native speaker review them.
"""

import hashlib
from dataclasses import dataclass
from datetime import date, timedelta

LANGUAGES = {
    "en": "English",
    "hi": "Hindi",
    "kn": "Kannada",
    "ta": "Tamil",
    "te": "Telugu",
    "mr": "Marathi",
}
# Locale for the browser's read-aloud voice.
SPEECH_LOCALE = {"en": "en-IN", "hi": "hi-IN", "kn": "kn-IN", "ta": "ta-IN", "te": "te-IN", "mr": "mr-IN"}


@dataclass(frozen=True)
class Word:
    word: str
    level: int  # 0: ages 1-4 (picture words), 1: 5-7, 2: 8-12, 3: 13+
    meaning: str  # simple English
    example: str
    tr: dict[str, str]  # language code -> translation
    lesson_only: bool = False  # glossary word, not picked as word of the day
    emoji: str | None = None  # picture for little ones
    tags: tuple[str, ...] = ()  # interests it belongs to (see services.personal.INTERESTS)


def _w(word, level, meaning, example, hi, kn, ta, te, mr, lesson_only=False, emoji=None, tags=()) -> Word:
    return Word(word, level, meaning, example, {"hi": hi, "kn": kn, "ta": ta, "te": te, "mr": mr}, lesson_only, emoji, tuple(tags))


def _p(word, emoji, meaning, example, hi, kn, ta, te, mr, *tags) -> Word:
    """A picture word for toddlers."""
    return _w(word, 0, meaning, example, hi, kn, ta, te, mr, emoji=emoji, tags=tags)


WORDS: list[Word] = [
    # ---- level 0: first picture words
    _p("apple", "🍎", "a round red or green fruit", "I eat an apple.", "सेब", "ಸೇಬು", "ஆப்பிள்", "ఆపిల్", "सफरचंद", "cooking"),
    _p("banana", "🍌", "a long yellow fruit", "The monkey likes bananas.", "केला", "ಬಾಳೆಹಣ್ಣು", "வாழைப்பழம்", "అరటిపండు", "केळं", "cooking"),
    _p("ball", "⚽", "a round toy you kick or throw", "Kick the ball!", "गेंद", "ಚೆಂಡು", "பந்து", "బంతి", "चेंडू", "sports"),
    _p("dog", "🐶", "a pet that barks: woof woof!", "The dog wags its tail.", "कुत्ता", "ನಾಯಿ", "நாய்", "కుక్క", "कुत्रा", "animals"),
    _p("cat", "🐱", "a soft pet that says meow", "The cat is sleeping.", "बिल्ली", "ಬೆಕ್ಕು", "பூனை", "పిల్లి", "मांजर", "animals"),
    _p("cow", "🐮", "a big farm animal that gives milk: moo!", "The cow says moo.", "गाय", "ಹಸು", "பசு", "ఆవు", "गाय", "animals"),
    _p("milk", "🥛", "a white drink that makes bones strong", "I drink my milk.", "दूध", "ಹಾಲು", "பால்", "పాలు", "दूध", "cooking"),
    _p("sun", "☀️", "the big bright light in the sky in the day", "The sun is hot.", "सूरज", "ಸೂರ್ಯ", "சூரியன்", "సూర్యుడు", "सूर्य", "space", "nature"),
    _p("moon", "🌙", "the light in the sky at night", "Good night, moon.", "चाँद", "ಚಂದ್ರ", "நிலா", "చంద్రుడు", "चंद्र", "space"),
    _p("car", "🚗", "it has wheels and goes vroom", "The car goes fast.", "गाड़ी", "ಕಾರು", "கார்", "కారు", "गाडी", "vehicles"),
    _p("bus", "🚌", "a big car that carries lots of people", "We go to school on the bus.", "बस", "ಬಸ್ಸು", "பேருந்து", "బస్సు", "बस", "vehicles"),
    _p("bird", "🐦", "an animal with wings that can fly", "The bird sings.", "चिड़िया", "ಹಕ್ಕಿ", "பறவை", "పక్షి", "पक्षी", "animals", "nature"),
    _p("fish", "🐟", "an animal that swims in water", "The fish swims.", "मछली", "ಮೀನು", "மீன்", "చేప", "मासा", "ocean", "animals"),
    _p("tree", "🌳", "a tall plant with leaves", "The tree is big.", "पेड़", "ಮರ", "மரம்", "చెట్టు", "झाड", "nature"),
    _p("flower", "🌸", "the pretty, colourful part of a plant", "Smell the flower.", "फूल", "ಹೂವು", "பூ", "పువ్వు", "फूल", "nature", "art"),
    _p("drum", "🥁", "you hit it to make music: boom boom!", "Bang the drum!", "ढोल", "ಡೋಲು", "மேளம்", "డోలు", "ढोल", "music"),
    _p("book", "📖", "it has pages with pictures and stories", "We read a book together.", "किताब", "ಪುಸ್ತಕ", "புத்தகம்", "పుస్తకం", "पुस्तक", "stories"),
    _p("teeth", "🦷", "the white parts in your mouth you chew with", "I brush my teeth.", "दाँत", "ಹಲ್ಲುಗಳು", "பற்கள்", "పళ్ళు", "दात"),
    # ---- words for each interest
    _w("elephant", 1, "a huge grey animal with a long trunk", "The elephant sprays water.", "हाथी", "ಆನೆ", "யானை", "ఏనుగు", "हत्ती", emoji="🐘", tags=("animals",)),
    _w("star", 1, "a tiny twinkling light in the night sky; really a faraway sun", "I wished on a star.", "तारा", "ನಕ್ಷತ್ರ", "நட்சத்திரம்", "నక్షత్రం", "तारा", emoji="⭐", tags=("space",)),
    _w("rocket", 1, "a machine that flies into space", "The rocket blasted off.", "रॉकेट", "ರಾಕೆಟ್", "ராக்கெட்", "రాకెట్", "रॉकेट", emoji="🚀", tags=("space",)),
    _w("dinosaur", 1, "a huge animal that lived long, long ago", "The dinosaur had sharp teeth.", "डायनासोर", "ಡೈನೋಸಾರ್", "டைனோசர்", "డైనోసార్", "डायनासोर", emoji="🦕", tags=("dinosaurs",)),
    _w("train", 1, "a long line of carriages that runs on tracks", "The train goes choo choo.", "रेलगाड़ी", "ರೈಲು", "ரயில்", "రైలు", "आगगाडी", emoji="🚂", tags=("vehicles",)),
    _w("song", 1, "music with words that you sing", "We sang a happy song.", "गाना", "ಹಾಡು", "பாடல்", "పాట", "गाणे", emoji="🎵", tags=("music",)),
    _w("dance", 1, "moving your body to music", "We dance at the party.", "नाचना", "ನೃತ್ಯ", "நடனம்", "నృత్యం", "नृत्य", emoji="💃", tags=("dance", "music")),
    _w("colour", 1, "red, blue, yellow and green are colours", "Blue is my favourite colour.", "रंग", "ಬಣ್ಣ", "நிறம்", "రంగు", "रंग", emoji="🎨", tags=("art",)),
    _w("wave", 1, "water in the sea that rises and rolls", "A big wave splashed us.", "लहर", "ಅಲೆ", "அலை", "అల", "लाट", emoji="🌊", tags=("ocean",)),
    _w("story", 1, "something that tells what happened, real or made up", "Tell me a bedtime story.", "कहानी", "ಕಥೆ", "கதை", "కథ", "गोष्ट", emoji="📚", tags=("stories",)),
    _w("planet", 2, "a huge ball in space that goes round a star, like Earth", "Jupiter is the biggest planet.", "ग्रह", "ಗ್ರಹ", "கிரகம்", "గ్రహం", "ग्रह", emoji="🪐", tags=("space",)),
    _w("fossil", 2, "the shape of a plant or animal from long ago, kept in rock", "We found a fossil of a shell.", "जीवाश्म", "ಪಳೆಯುಳಿಕೆ", "புதைபடிவம்", "శిలాజం", "जीवाश्म", emoji="🦴", tags=("dinosaurs",)),
    _w("team", 2, "a group of people who play or work together", "Our team won the match.", "टीम", "ತಂಡ", "அணி", "జట్టు", "संघ", emoji="🏏", tags=("sports",)),
    _w("practice", 2, "doing something again and again to get better", "Practice makes you better at cricket.", "अभ्यास", "ಅಭ್ಯಾಸ", "பயிற்சி", "సాధన", "सराव", emoji="🎯", tags=("sports", "music", "dance")),
    _w("rhythm", 2, "the steady beat in music", "Clap to the rhythm.", "लय", "ಲಯ", "தாளம்", "లయ", "ताल", emoji="🥁", tags=("music", "dance")),
    _w("recipe", 2, "the steps for cooking something", "We followed the recipe for dosa.", "नुस्खा", "ಪಾಕವಿಧಾನ", "செய்முறை", "వంటకం", "पाककृती", emoji="🍳", tags=("cooking",)),
    _w("taste", 2, "what food is like in your mouth: sweet, salty, sour", "Lemons taste sour.", "स्वाद", "ರುಚಿ", "சுவை", "రుచి", "चव", emoji="👅", tags=("cooking",)),
    _w("seed", 2, "the tiny part of a plant that grows into a new plant", "We planted a seed.", "बीज", "ಬೀಜ", "விதை", "విత్తనం", "बी", emoji="🌱", tags=("nature",)),
    _w("imagine", 2, "to make a picture in your mind", "Imagine you can fly!", "कल्पना करना", "ಕಲ್ಪಿಸು", "கற்பனை செய்", "ఊహించు", "कल्पना करणे", emoji="💭", tags=("stories", "art")),
    _w("experiment", 2, "a test to find out what happens", "Our experiment made the volcano fizz.", "प्रयोग", "ಪ್ರಯೋಗ", "சோதனை", "ప్రయోగం", "प्रयोग", emoji="🧪", tags=("science",)),
    _w("magnet", 2, "a metal that pulls iron things towards it", "The magnet picked up the pins.", "चुंबक", "ಅಯಸ್ಕಾಂತ", "காந்தம்", "అయస్కాంతం", "लोहचुंबक", emoji="🧲", tags=("science",)),
    _w("strategy", 3, "a plan to win or to reach a goal", "Our strategy won the game.", "रणनीति", "ಕಾರ್ಯತಂತ್ರ", "உத்தி", "వ్యూహం", "रणनीती", emoji="🎮", tags=("gaming", "sports")),
    _w("habitat", 3, "the natural home of an animal or plant", "The ocean is a whale's habitat.", "आवास", "ಆವಾಸಸ್ಥಾನ", "வாழ்விடம்", "ఆవాసం", "अधिवास", emoji="🏞️", tags=("animals", "nature", "ocean")),
    # ---- level 1
    _w("happy", 1, "feeling good and glad", "I feel happy when I play with my friends.", "खुश", "ಸಂತೋಷ", "மகிழ்ச்சி", "సంతోషం", "आनंदी"),
    _w("sad", 1, "feeling unhappy", "It is okay to feel sad sometimes.", "उदास", "ದುಃಖ", "சோகம்", "విచారం", "दुःखी"),
    _w("healthy", 1, "strong and well, not sick", "Fruits help keep my body healthy.", "स्वस्थ", "ಆರೋಗ್ಯಕರ", "ஆரோக்கியமான", "ఆరోగ్యకరమైన", "निरोगी"),
    _w("water", 1, "the clear drink that keeps your body going", "I drink water when I am thirsty.", "पानी", "ನೀರು", "தண்ணீர்", "నీరు", "पाणी"),
    _w("brave", 1, "ready to do something even when you feel scared", "She was brave at the doctor's.", "बहादुर", "ಧೈರ್ಯಶಾಲಿ", "தைரியமான", "ధైర్యంగల", "धाडसी"),
    _w("gentle", 1, "soft and careful, not rough", "Be gentle with the little puppy.", "कोमल", "ಮೃದು", "மென்மையான", "సున్నితమైన", "सौम्य"),
    _w("sleep", 1, "resting with your eyes closed so your body can grow", "I sleep early on school nights.", "नींद", "ನಿದ್ರೆ", "தூக்கம்", "నిద్ర", "झोप"),
    _w("clean", 1, "without dirt or germs", "I keep my hands clean.", "साफ़", "ಸ್ವಚ್ಛ", "சுத்தமான", "శుభ్రమైన", "स्वच्छ"),
    _w("kind", 1, "nice and caring to others", "It is kind to help a friend who is sad.", "दयालु", "ದಯೆಯುಳ್ಳ", "அன்பான", "దయగల", "दयाळू"),
    _w("share", 1, "to give some of what you have to others", "We share our crayons.", "बाँटना", "ಹಂಚಿಕೊಳ್ಳು", "பகிர்தல்", "పంచుకోవడం", "वाटून घेणे"),
    _w("safe", 1, "not in danger", "I feel safe at home.", "सुरक्षित", "ಸುರಕ್ಷಿತ", "பாதுகாப்பான", "సురక్షితమైన", "सुरक्षित"),
    _w("strong", 1, "having lots of power in your body or mind", "Milk helps make my bones strong.", "मज़बूत", "ಬಲಶಾಲಿ", "வலிமையான", "బలమైన", "बलवान"),
    _w("tired", 1, "needing rest or sleep", "I am tired after running.", "थका हुआ", "ದಣಿದ", "சோர்வான", "అలసిపోయిన", "थकलेला"),
    _w("help", 1, "to make things easier for someone", "I can ask a grown-up for help.", "मदद", "ಸಹಾಯ", "உதவி", "సహాయం", "मदत"),
    _w("friend", 1, "someone you like and trust", "My friend and I play together.", "दोस्त", "ಸ್ನೇಹಿತ", "நண்பர்", "స్నేహితుడు", "मित्र"),
    _w("thirsty", 1, "needing a drink", "After football I am very thirsty.", "प्यासा", "ಬಾಯಾರಿಕೆ", "தாகம்", "దాహం", "तहानलेला"),
    # ---- level 2
    _w("germs", 2, "tiny living things that can make you sick", "Soap washes germs off your hands.", "कीटाणु", "ರೋಗಾಣುಗಳು", "கிருமிகள்", "క్రిములు", "जंतू"),
    _w("energy", 2, "the power your body uses to move and think", "Breakfast gives me energy for school.", "ऊर्जा", "ಶಕ್ತಿ", "ஆற்றல்", "శక్తి", "ऊर्जा"),
    _w("protein", 2, "food that helps build your muscles, like dal, eggs and paneer", "Dal has lots of protein.", "प्रोटीन", "ಪ್ರೋಟೀನ್", "புரதம்", "ప్రోటీన్", "प्रथिने"),
    _w("exercise", 2, "moving your body to keep it fit", "Cycling is good exercise.", "व्यायाम", "ವ್ಯಾಯಾಮ", "உடற்பயிற்சி", "వ్యాయామం", "व्यायाम"),
    _w("honest", 2, "telling the truth", "Being honest builds trust.", "ईमानदार", "ಪ್ರಾಮಾಣಿಕ", "நேர்மையான", "నిజాయితీగల", "प्रामाणिक"),
    _w("confident", 2, "believing you can do something", "I felt confident before my test.", "आत्मविश्वासी", "ಆತ್ಮವಿಶ್ವಾಸದ", "தன்னம்பிக்கையான", "ఆత్మవిశ్వాసంగల", "आत्मविश्वासू"),
    _w("patient", 2, "able to wait without getting upset", "Be patient while the cake bakes.", "धैर्यवान", "ತಾಳ್ಮೆಯುಳ್ಳ", "பொறுமையான", "ఓపికగల", "संयमी"),
    _w("calm", 2, "quiet and relaxed, not worried", "Deep breaths help me feel calm.", "शांत", "ಶಾಂತ", "அமைதியான", "ప్రశాంతమైన", "शांत"),
    _w("polite", 2, "speaking and acting with good manners", "Saying 'please' is polite.", "विनम्र", "ವಿನಯಶೀಲ", "பணிவான", "మర్యాదగల", "नम्र"),
    _w("hygiene", 2, "keeping yourself clean to stay healthy", "Brushing your teeth is good hygiene.", "स्वच्छता", "ನೈರ್ಮಲ್ಯ", "சுகாதாரம்", "పరిశుభ్రత", "स्वच्छता"),
    _w("curious", 2, "wanting to know or learn something", "Curious kids ask lots of questions.", "जिज्ञासु", "ಕುತೂಹಲಿ", "ஆர்வமுள்ள", "ఆసక్తిగల", "जिज्ञासू"),
    _w("private", 2, "just for you, not for everyone", "My diary is private.", "निजी", "ಖಾಸಗಿ", "தனிப்பட்ட", "వ్యక్తిగత", "खासगी"),
    _w("careful", 2, "paying attention so nothing goes wrong", "Be careful when crossing the road.", "सावधान", "ಜಾಗರೂಕ", "கவனமான", "జాగ్రత్తగల", "सावध"),
    _w("balanced", 2, "having the right amount of each thing", "A balanced meal has dal, rice and vegetables.", "संतुलित", "ಸಮತೋಲಿತ", "சமச்சீரான", "సమతుల్యమైన", "संतुलित"),
    _w("trust", 2, "believing someone is honest and will keep you safe", "I trust my teacher.", "भरोसा", "ನಂಬಿಕೆ", "நம்பிக்கை", "నమ్మకం", "विश्वास"),
    _w("focus", 2, "to pay full attention to one thing", "I switch off the TV so I can focus.", "ध्यान", "ಗಮನ", "கவனம்", "ఏకాగ్రత", "लक्ष"),
    # ---- level 3
    _w("consent", 3, "saying yes freely, and knowing you can always say no", "Always ask for consent before a hug.", "सहमति", "ಒಪ್ಪಿಗೆ", "சம்மதம்", "సమ్మతి", "संमती"),
    _w("anxiety", 3, "a strong worried or nervous feeling", "Exams can cause anxiety.", "चिंता", "ಆತಂಕ", "பதட்டம்", "ఆందోళన", "चिंता"),
    _w("boundary", 3, "a limit you set about what feels okay for you", "It's fine to set a boundary with friends.", "सीमा", "ಮಿತಿ", "எல்லை", "హద్దు", "मर्यादा"),
    _w("nutrition", 3, "the food your body needs to grow and stay well", "Good nutrition helps you concentrate.", "पोषण", "ಪೋಷಣೆ", "ஊட்டச்சத்து", "పోషణ", "पोषण"),
    _w("immunity", 3, "your body's power to fight off illness", "Vaccines build immunity.", "रोग प्रतिरोधक क्षमता", "ರೋಗನಿರೋಧಕ ಶಕ್ತಿ", "நோய் எதிர்ப்பு சக்தி", "రోగనిరోధక శక్తి", "रोगप्रतिकारशक्ती"),
    _w("hormones", 3, "chemical messengers in your body that cause changes, like in puberty", "Hormones cause your body to change in puberty.", "हार्मोन", "ಹಾರ್ಮೋನುಗಳು", "ஹார்மோன்கள்", "హార్మోన్లు", "संप्रेरके"),
    _w("empathy", 3, "understanding how someone else feels", "Showing empathy makes friendships stronger.", "सहानुभूति", "ಸಹಾನುಭೂತಿ", "பிறர் உணர்வைப் புரிதல்", "సహానుభూతి", "सहानुभूती"),
    _w("respect", 3, "treating someone as important and valuable", "We show respect by listening.", "सम्मान", "ಗೌರವ", "மரியாதை", "గౌరవం", "आदर"),
    _w("routine", 3, "the things you do regularly, in the same order", "A bedtime routine helps you sleep.", "दिनचर्या", "ದಿನಚರಿ", "தினசரி வழக்கம்", "దినచర్య", "दिनक्रम"),
    _w("stress", 3, "feeling under pressure or overwhelmed", "Talking to someone can reduce stress.", "तनाव", "ಒತ್ತಡ", "மன அழுத்தம்", "ఒత్తిడి", "ताण"),
    _w("confidential", 3, "kept secret between a few people", "What you tell a doctor is confidential.", "गोपनीय", "ಗೋಪ್ಯ", "ரகசியமான", "గోప్యమైన", "गोपनीय"),
    _w("wellbeing", 3, "feeling healthy, happy and okay in your life", "Sleep and friends matter for your wellbeing.", "कल्याण", "ಯೋಗಕ್ಷೇಮ", "நலம்", "శ్రేయస్సు", "कल्याण"),
    # ---- lesson words (shown when tapped in lessons and chats)
    _w("private parts", 1, "the parts of your body covered by underwear", "Your private parts belong to you.", "गुप्तांग", "ಖಾಸಗಿ ಅಂಗಗಳು", "அந்தரங்க உறுப்புகள்", "మర్మాంగాలు", "गुप्तांग", True),
    _w("puberty", 2, "the time when a child's body starts changing into a grown-up's", "Puberty usually starts between 8 and 14.", "यौवन", "ಪ್ರೌಢಾವಸ್ಥೆ", "பருவமடைதல்", "యుక్తవయస్సు", "वयात येणे", True),
    _w("period", 2, "a few days each month when blood comes out of the vagina; a normal part of growing up for girls", "Many girls get their first period around age 12.", "मासिक धर्म", "ಮುಟ್ಟು", "மாதவிடாய்", "నెలసరి", "मासिक पाळी", True),
    _w("sweat", 2, "water your skin makes to cool you down", "Running makes me sweat.", "पसीना", "ಬೆವರು", "வியர்வை", "చెమట", "घाम", True),
    _w("pimples", 2, "small red bumps on the skin", "Washing your face helps with pimples.", "मुँहासे", "ಮೊಡವೆ", "பருக்கள்", "మొటిమలు", "मुरुम", True),
    _w("feelings", 1, "what you feel inside, like happy, angry or scared", "All feelings are okay.", "भावनाएँ", "ಭಾವನೆಗಳು", "உணர்வுகள்", "భావాలు", "भावना", True),
    _w("fever", 1, "when your body gets hotter than normal because it is fighting germs", "I stayed home with a fever.", "बुखार", "ಜ್ವರ", "காய்ச்சல்", "జ్వరం", "ताप", True),
    _w("medicine", 1, "something a doctor gives to help you get better", "Only take medicine a grown-up gives you.", "दवा", "ಔಷಧಿ", "மருந்து", "మందు", "औषध", True),
    _w("secret", 1, "something kept hidden from others", "Secrets that make you feel bad should be told.", "राज़", "ರಹಸ್ಯ", "ரகசியம்", "రహస్యం", "गुपित", True),
    _w("surprise", 1, "a happy secret that everyone finds out soon", "A birthday party can be a surprise.", "आश्चर्य", "ಅಚ್ಚರಿ", "ஆச்சரியம்", "ఆశ్చర్యం", "आश्चर्य", True),
    _w("vaccine", 2, "a medicine, often an injection, that teaches your body to fight a disease", "Vaccines protect you from measles.", "टीका", "ಲಸಿಕೆ", "தடுப்பூசி", "టీకా", "लस", True),
    _w("emotions", 2, "another word for feelings", "It helps to name your emotions.", "भावनाएँ", "ಭಾವನೆಗಳು", "உணர்ச்சிகள்", "భావోద్వేగాలు", "भावना", True),
]
BY_WORD = {w.word: w for w in WORDS}


def level_for_age(age: int) -> int:
    return 0 if age <= 4 else 1 if age <= 7 else 2 if age <= 12 else 3


def card(w: Word, lang: str) -> dict:
    return {
        "word": w.word,
        "emoji": w.emoji,
        "meaning": w.meaning,
        "example": w.example,
        "translation": w.tr.get(lang) if lang != "en" else None,
        "level": w.level,
    }


REPEAT_GAP = 3  # a word doesn't come back within this many days (while it hasn't been learned)


def word_of_the_day(
    profile_id: str, age: int, learned: set[str], on: date, interests: list[str] = (), dislikes: list[str] = ()
) -> Word:
    """Same word all day for a child. Every other day it's a word about something they love (at or one below their
    level); never a word tagged with something they dislike; skips words they've learned.

    Each child walks through their own shuffled order of each list, one step every two days, and the "loves" list and
    the general list never share a word, so a word can't come back within a few days."""
    level = level_for_age(age)
    usable = [w for w in WORDS if not w.lesson_only and w.word not in learned and not set(w.tags) & set(dislikes)]
    # Little ones only get picture words; older children can get an interest word from one level down.
    levels = {0} if level == 0 else {level, level - 1}
    loved = [w for w in usable if w.level in levels and set(w.tags) & set(interests)]
    general = [w for w in usable if w.level == level and w not in loved]
    if len(loved) < 2:  # too few to alternate without repeating: everything goes in one list
        general, loved = [w for w in usable if w.level == level] or loved, []
    if not general and not loved:  # learned everything at their level: review easier and harder ones
        general = usable or [w for w in WORDS if not w.lesson_only]
    day = on.toordinal()
    pool = loved if loved and (day % 2 == 0 or not general) else general
    step = day // 2 if loved and general else day
    rank = lambda w: hashlib.sha256(f"{profile_id}:{w.word}".encode()).hexdigest()  # noqa: E731
    pool = sorted(pool, key=rank)
    return pool[step % len(pool)]


def streak(days: set[date], today: date) -> int:
    """Consecutive days with at least one learned word, ending today (or yesterday, so it doesn't reset at breakfast)."""
    day = today if today in days else today - timedelta(days=1)
    n = 0
    while day in days:
        n += 1
        day -= timedelta(days=1)
    return n


def glossary(lang: str, age: int) -> list[dict]:
    # Teens don't need "happy" highlighted; little ones shouldn't see "confidential" everywhere.
    level = level_for_age(age)
    if level == 0:  # little ones don't read: their "glossary" is the picture words, used by the picture game
        return [card(w, lang) for w in WORDS if w.level == 0]
    return [card(w, lang) for w in WORDS if (w.lesson_only or w.level >= max(level - 1, 1)) and w.level <= level + 1]
