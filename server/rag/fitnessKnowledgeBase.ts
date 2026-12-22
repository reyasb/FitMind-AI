import crypto from 'crypto';

export type FitnessKnowledgeCategory =
  | 'Muscle Hypertrophy'
  | 'Progressive Overload'
  | 'Training Experience Principles'
  | 'Exercise Selection & Splits'
  | 'Macronutrients'
  | 'Energy Balance'
  | 'Body Composition Goals'
  | 'Workout Nutrition Timing'
  | 'Recovery & Sleep'
  | 'Hydration & General Fitness'
  | 'Strength & Endurance'
  | 'Safety & Medical Guidance';

export type KnowledgeContentType = 'sourced_guideline' | 'general_explanation' | 'mixed';

export interface FitnessKnowledgeSection {
  sectionTitle: string;
  contentType: KnowledgeContentType;
  sourcedGuidance: string;
  generalExplanation: string;
}

export interface FitnessKnowledgeDocument {
  docId: string;
  title: string;
  category: FitnessKnowledgeCategory;
  organization: string;
  reference: string;
  referenceUrl: string;
  publicationYear: string;
  version: string;
  tags: string[];
  sections: FitnessKnowledgeSection[];
}

export interface KnowledgeChunk {
  chunkId: string;
  docId: string;
  chunkIndex: number;
  title: string;
  section: string;
  category: FitnessKnowledgeCategory;
  organization: string;
  reference: string;
  referenceUrl: string;
  publicationYear: string;
  version: string;
  contentType: KnowledgeContentType;
  contentHash: string;
  tokenEstimate: number;
  text: string;
  tags: string[];
}

export interface ChunkingOptions {
  targetTokens?: number;
  minTokens?: number;
  maxTokens?: number;
  overlapTokens?: number;
}

/**
 * Curated, traceable FitMind AI Fitness Knowledge Base covering all 12 core domains.
 * Original educational syntheses referencing published position stands and guidelines
 * from ACSM, ISSN, NSCA, WHO, AASM/SRS, and ICMR-NIN without reproducing copyrighted text.
 * Extensible: append new FitnessKnowledgeDocument items and re-run vector sync.
 */
export const FITNESS_KNOWLEDGE_DOCUMENTS: FitnessKnowledgeDocument[] = [
  // 1. Muscle Hypertrophy & Muscle Growth
  {
    docId: 'kb-hypertrophy-acsm-2009',
    title: 'Muscle Hypertrophy Mechanisms, Volume, and Rep Ranges',
    category: 'Muscle Hypertrophy',
    organization: 'American College of Sports Medicine (ACSM)',
    reference:
      'ACSM Position Stand: Progression Models in Resistance Training for Healthy Adults. Medicine & Science in Sports & Exercise, 41(3), 687–708 (2009).',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    publicationYear: '2009',
    version: 'FitMind-KB-v1.0',
    tags: [
      'hypertrophy',
      'muscle growth',
      'muscle gain',
      'sets',
      'reps',
      'volume',
      'rest intervals',
      'mechanical tension',
    ],
    sections: [
      {
        sectionTitle: 'Loading Zones, Repetition Ranges, and Rest Periods for Hypertrophy',
        contentType: 'mixed',
        sourcedGuidance:
          'The ACSM 2009 Position Stand on Progression Models in Resistance Training recommends loading between roughly 70% and 85% of one-repetition maximum (1RM) for approximately 8–12 repetitions per set across 1–3 sets per exercise for novice lifters, progressing to multiple-set programs (3–6 sets) with 1–12 repetition ranges emphasizing 6–12RM for intermediate and advanced hypertrophy goals. Rest periods of 1–2 minutes for novice and intermediate training, and 2–3 minutes for heavy multi-joint lifts, help maintain training volume and mechanical quality.',
        generalExplanation:
          'In practical coaching, skeletal muscle growth is primarily driven by sufficient mechanical tension applied across challenging sets taken close to muscular fatigue with controlled technique. Beginners respond strongly to moderate weekly volumes (around 8–12 hard sets per major muscle group per week) because their nervous system and muscle fibers are highly sensitive to new stimuli. As lifters advance, gradually scaling toward 12–18+ quality sets per muscle group per week split across 2 or more weekly exposures helps sustain hypertrophy without sacrificing recovery. Consistent adherence, full controlled range of motion, and progressive rep or load improvements matter more than chasing soreness.',
      },
      {
        sectionTitle: 'Training Frequency and Exercise Execution for Lean Mass Gain',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM progression guidelines advise training major muscle groups 2–3 days per week for novices and 3–6 total weekly sessions for intermediate to advanced individuals depending on the chosen split. Controlled repetition velocities (moderate cadence for beginners and varied controlled cadences for experienced lifters) preserve joint alignment while maximizing muscular recruitment.',
        generalExplanation:
          'Distributing weekly volume across at least two sessions per muscle group allows higher set quality compared to cramming all work into one fatiguing session. Beginners aiming for muscle gain benefit most from learning foundational compound patterns—squats or leg presses, hip hinges, horizontal and vertical pushes, and horizontal and vertical pulls—before adding high volumes of isolation movements. Tracking load, repetitions, and perceived effort each session turns muscle growth from guesswork into measurable progression.',
      },
    ],
  },

  // 2. Progressive Overload
  {
    docId: 'kb-progressive-overload-acsm-nsca',
    title: 'Progressive Overload Principles and Double Progression',
    category: 'Progressive Overload',
    organization: 'ACSM & NSCA',
    reference:
      'ACSM Position Stand: Progression Models in Resistance Training for Healthy Adults (2009); NSCA Essentials of Strength Training and Conditioning (4th ed.).',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    publicationYear: '2009 / 2016',
    version: 'FitMind-KB-v1.0',
    tags: [
      'progressive overload',
      'double progression',
      'load increase',
      '2-for-2 rule',
      'plateau',
      'deload',
      'volume',
    ],
    sections: [
      {
        sectionTitle: 'Systematic Overload Variables and the 2–10% Load Progression Rule',
        contentType: 'mixed',
        sourcedGuidance:
          'Both the ACSM Position Stand (2009) and NSCA training principles state that continued physiological adaptation requires progressively increasing training stress over time. When an individual can perform 1–2 repetitions above the target repetition goal on two consecutive training sessions (commonly referenced in NSCA education as the 2-for-2 rule), ACSM recommends increasing resistance by approximately 2%–10%, using smaller increments for upper-body or small-muscle exercises and larger increments for lower-body compound lifts.',
        generalExplanation:
          'Progressive overload does not only mean adding weight to the bar every workout. Lifters can progress safely through five primary levers: (1) adding repetitions within a target range (double progression, such as moving from 3×8 to 3×12 before increasing load), (2) adding small resistance increments, (3) adding a productive working set when recovery permits, (4) improving technique, range of motion, or tempo control with the same weight, and (5) increasing work density modestly while maintaining rep quality. For home or bodyweight workouts without heavy plates, slowing the eccentric lowering phase, shortening leverage advantages, or increasing resistance band tension provides genuine mechanical overload.',
      },
      {
        sectionTitle: 'Managing Training Plateaus and Planned Deloads',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM and NSCA periodization principles emphasize planned variation in volume and intensity across training blocks to minimize staleness and overreaching while supporting long-term strength and hypertrophy gains.',
        generalExplanation:
          'When performance stalls for 2–3 consecutive weeks across multiple lifts—accompanied by elevated fatigue, poor sleep, or joint irritation—forcing heavier weights usually worsens technique and injury risk. A structured 5–7 day deload (reducing working sets by roughly 30%–50% or moderating load while maintaining crisp movement patterns) clears accumulated fatigue so progressive overload can resume reliably.',
      },
    ],
  },

  // 3. Beginner, Intermediate, and Advanced Workout Principles
  {
    docId: 'kb-experience-levels-acsm-who',
    title: 'Beginner, Intermediate, and Advanced Resistance Training Principles',
    category: 'Training Experience Principles',
    organization: 'ACSM & World Health Organization (WHO)',
    reference:
      'ACSM Position Stand: Progression Models in Resistance Training (2009); WHO Guidelines on Physical Activity and Sedentary Behaviour (2020).',
    referenceUrl: 'https://www.who.int/publications/i/item/9789240015128',
    publicationYear: '2009 / 2020',
    version: 'FitMind-KB-v1.0',
    tags: [
      'beginner',
      'intermediate',
      'advanced',
      'novice',
      'frequency',
      'who guidelines',
      'muscle strengthening',
    ],
    sections: [
      {
        sectionTitle: 'Novice / Beginner Adaptation and Foundation Building',
        contentType: 'mixed',
        sourcedGuidance:
          'WHO 2020 Guidelines advise adults to perform muscle-strengthening activities involving all major muscle groups on 2 or more days per week alongside 150–300 minutes of moderate-intensity aerobic activity (or 75–150 minutes vigorous). ACSM classifies beginners (typically under ~6 months of consistent resistance training) as benefiting from 2–3 total-body sessions per week using moderate loads (60%–70% 1RM for 8–12 reps) and focusing heavily on motor learning and exercise technique.',
        generalExplanation:
          'Beginners gain strength rapidly during the first 6–12 weeks largely through neural efficiency—better muscle fiber recruitment and coordination—followed by steady lean tissue growth. Starting with 3 full-body workouts per week on non-consecutive days gives beginners high practice frequency on core movements while allowing 48 hours of recovery between sessions. Avoiding excessive junk volume early on prevents debilitating soreness and builds sustainable consistency.',
      },
      {
        sectionTitle: 'Intermediate and Advanced Periodization Demands',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM guidelines note that intermediate lifters (roughly 6+ months of consistent training) generally progress best with 3–4 weekly sessions (such as upper/lower or split routines) and multiple sets per exercise across varied rep ranges. Advanced lifters (multiple years of structured training) typically train 4–6 days per week and rely on structured periodization—such as linear, undulating, or block progression—to keep adapting.',
        generalExplanation:
          'Because adaptation slows as a lifter nears higher strength and muscular development, intermediate and advanced athletes require tighter management of weekly set volume, exercise rotation for weak points, and fatigue monitoring. Leaving 1–3 repetitions in reserve (RIR) on most working sets lets experienced lifters accumulate high quality volume across the week without burning out connective tissues or central nervous system recovery.',
      },
    ],
  },

  // 4. Exercise Selection and Training Splits
  {
    docId: 'kb-exercise-selection-splits-nsca-acsm',
    title: 'Exercise Selection, Movement Balance, and Weekly Training Splits',
    category: 'Exercise Selection & Splits',
    organization: 'NSCA & ACSM',
    reference:
      'NSCA Essentials of Strength Training and Conditioning (4th ed.); ACSM Progression Models in Resistance Training (2009).',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    publicationYear: '2009 / 2016',
    version: 'FitMind-KB-v1.0',
    tags: [
      'training split',
      'full body',
      'upper lower',
      'push pull legs',
      'ppl',
      'compound exercises',
      'isolation',
      'home workout',
      'equipment',
    ],
    sections: [
      {
        sectionTitle: 'Compound-First Exercise Ordering and Muscular Balance',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM and NSCA program design standards recommend prioritizing large-muscle, multi-joint (compound) exercises before small-muscle, single-joint (isolation) exercises, and pairing agonist and antagonist muscle groups across the weekly plan to promote joint stability and balanced development.',
        generalExplanation:
          'A balanced weekly program covers six foundational human movement patterns: knee-dominant lower body (squat, split squat, leg press), hip-dominant lower body (Romanian deadlift, hip thrust, glute bridge), horizontal push (bench press, dumbbell press, push-up), horizontal pull (rows), vertical push (overhead press), and vertical pull (pull-ups, lat pulldowns), supplemented by targeted core and isolation work. Matching exercises strictly to a user’s available equipment—whether commercial gym machines, home dumbbells, resistance bands, or bodyweight—ensures plans are executable without missing gear.',
      },
      {
        sectionTitle: 'Choosing the Right Weekly Training Split by Schedule',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM frequency recommendations support structuring weekly splits around realistic weekly attendance so each major muscle group receives adequate stimulus and at least 48 hours before repeating heavy targeted sessions.',
        generalExplanation:
          'Practical split selection follows weekly availability: 2–3 days/week fits a Full Body split (hitting every major muscle group 2–3× weekly); 4 days/week fits an Upper/Lower split (2× weekly frequency per muscle group with balanced recovery); 5 days/week fits Upper/Lower + Full Body or Push/Pull/Legs/Upper/Lower; and 6 days/week fits a Push/Pull/Legs (PPL) rotation for experienced lifters with strong sleep and nutrition support. The best split is always the one a user can execute consistently week after week.',
      },
    ],
  },

  // 5. Protein, Carbohydrates, and Dietary Fats
  {
    docId: 'kb-macronutrients-issn-icmr',
    title: 'Evidence-Based Protein, Carbohydrate, and Dietary Fat Guidelines',
    category: 'Macronutrients',
    organization: 'ISSN & ICMR-NIN',
    reference:
      'ISSN Position Stand: Protein and Exercise, Jäger et al., JISSN 14:20 (2017); ISSN Exercise & Sports Nutrition Review Update, Kerksick et al., JISSN 15:38 (2018); ICMR-NIN Nutrient Requirements for Indians (2020).',
    referenceUrl: 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0177-8',
    publicationYear: '2017 / 2018 / 2020',
    version: 'FitMind-KB-v1.0',
    tags: [
      'protein',
      'carbohydrates',
      'fats',
      'macronutrients',
      'macros',
      'daily protein',
      'g/kg',
      'fiber',
      'icmr',
      'issn',
    ],
    sections: [
      {
        sectionTitle: 'Daily Protein Intake, Per-Meal Distribution, and Quality',
        contentType: 'mixed',
        sourcedGuidance:
          'The ISSN Position Stand on Protein and Exercise (Jäger et al., 2017) states that an overall daily protein intake of 1.4–2.0 g protein/kg body weight/day is sufficient for most exercising individuals to build and maintain muscle mass, while higher intakes (up to ~2.3–3.1 g/kg fat-free mass) may be needed during hypocaloric fat-loss phases in resistance-trained individuals. Acute doses of approximately 0.25 g/kg body weight (or 20–40 g of high-quality protein) evenly spaced every 3–4 hours stimulate muscle protein synthesis effectively. For general sedentary Indian adults, ICMR-NIN (2020) sets the Recommended Dietary Allowance (RDA) at 0.83 g/kg/day as a baseline minimum to prevent deficiency.',
        generalExplanation:
          'For active adults using FitMind AI, targeting roughly 1.6–2.2 g/kg of body weight daily (scaled sensibly if body fat is very high by anchoring closer to lean or target weight) supports hypertrophy, strength recovery, and satiety. Vegetarians and Indian-diet athletes can hit protein targets reliably by combining dairy (curd, paneer, milk, whey), legumes and pulses with cereals (dal, rajma, chana, sambar), soy foods (soya chunks, tofu), and eggs if eggetarian. Note: For exact food calorie and macro numbers, FitMind AI always uses its deterministic Nutrition RAG database rather than guessing.',
      },
      {
        sectionTitle: 'Carbohydrates, Dietary Fats, and Fiber for Active Adults',
        contentType: 'mixed',
        sourcedGuidance:
          'The ACSM/AND/DC Joint Position Statement (2016) and ISSN Review (2018) advise scaling carbohydrate intake to daily training demand: roughly 3–5 g/kg/day for light or low-intensity skill work, 5–7 g/kg/day for moderate training (~1 hour/day), and 6–10 g/kg/day for high-volume endurance training. Dietary fat should generally comprise about 20%–35% of total daily energy intake (avoiding chronic intake below ~20% of calories to support fat-soluble vitamins and hormone health). ICMR-NIN recommends dietary fiber around 25–40 g/day from whole grains, pulses, vegetables, and fruits.',
        generalExplanation:
          'Carbohydrates are the primary fuel for moderate-to-high-intensity resistance training and endurance intervals; chronically under-eating carbs can cause flat gym performance and sluggish recovery. Emphasize minimally processed sources like rice, oats, whole wheat chapati, millets, potatoes, lentils, and fruits, paired with unsaturated fats from nuts, seeds, olive/mustard/groundnut oils, and fatty fish if non-vegetarian.',
      },
    ],
  },

  // 6. Calorie Surplus, Calorie Deficit, and Maintenance
  {
    docId: 'kb-energy-balance-acsm-issn',
    title: 'Energy Balance: Calorie Maintenance, Surplus, and Deficit Principles',
    category: 'Energy Balance',
    organization: 'ACSM / AND / DC & ISSN',
    reference:
      'ACSM/AND/DC Joint Position Statement: Nutrition and Athletic Performance (2016); ISSN Position Stand: Diets and Body Composition, Aragon et al., JISSN 14:16 (2017).',
    referenceUrl: 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0174-y',
    publicationYear: '2016 / 2017',
    version: 'FitMind-KB-v1.0',
    tags: [
      'calories',
      'calorie deficit',
      'calorie surplus',
      'maintenance',
      'tdee',
      'bmr',
      'energy balance',
      'fat loss',
      'weight gain',
    ],
    sections: [
      {
        sectionTitle: 'Understanding Maintenance Energy (TDEE), Deficits, and Surpluses',
        contentType: 'mixed',
        sourcedGuidance:
          'The ISSN Position Stand on Diets and Body Composition (Aragon et al., 2017) emphasizes that sustained fat loss requires a negative energy balance (calorie deficit), while sustained lean tissue accretion is best supported by adequate protein combined with resistance training and, for most trained lifters, a modest energy surplus. Across diet types (low-carb, low-fat, balanced), body-fat reduction is primarily governed by overall caloric deficit, protein adequacy, and long-term adherence.',
        generalExplanation:
          'Estimated Total Daily Energy Expenditure (TDEE) combines Basal Metabolic Rate (BMR, commonly estimated via Mifflin-St Jeor equations), daily non-exercise activity (NEAT/steps), structured exercise, and the thermic effect of food. Because predictive formulas have individual variance of 10%–15%, calculated calorie targets are starting estimates—not rigid prescriptions. Tracking 2–4 week body-weight trends alongside waist measurements and gym performance tells you whether your true intake is in maintenance, a moderate deficit (commonly ~300–500 kcal/day below TDEE for sustainable fat loss), or a conservative surplus (commonly ~200–350 kcal/day above TDEE to limit excess fat gain).',
      },
      {
        sectionTitle: 'Avoiding Low Energy Availability and Crash Dieting',
        contentType: 'mixed',
        sourcedGuidance:
          'The ACSM/AND/DC Joint Position Statement (2016) warns that chronic severe energy deficits and Low Energy Availability (LEA) impair recovery, immune function, endocrine health, bone mineral density, and athletic performance.',
        generalExplanation:
          'Aggressive crash diets often cause rapid water and glycogen loss initially, followed by muscle loss, intense hunger, and rebound weight gain. For adults targeting fat loss, aiming for a gradual pace of roughly 0.25%–0.75% of body weight per week while keeping resistance training and high protein intake intact preserves lean muscle far better than extreme calorie slashing.',
      },
    ],
  },

  // 7. Bulking, Cutting, and Body Recomposition
  {
    docId: 'kb-bulk-cut-recomp-issn',
    title: 'Bulking vs. Cutting vs. Body Recomposition Decision Framework',
    category: 'Body Composition Goals',
    organization: 'International Society of Sports Nutrition (ISSN)',
    reference:
      'ISSN Position Stand: Diets and Body Composition, Aragon et al., JISSN 14:16 (2017); ISSN Position Stand: Protein and Exercise, Jäger et al., JISSN 14:20 (2017).',
    referenceUrl: 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0174-y',
    publicationYear: '2017',
    version: 'FitMind-KB-v1.0',
    tags: [
      'bulk',
      'bulking',
      'cut',
      'cutting',
      'body recomposition',
      'recomp',
      'fat loss',
      'lean bulk',
      'muscle gain',
    ],
    sections: [
      {
        sectionTitle: 'Lean Bulking vs. Body Recomposition: When Each Works Best',
        contentType: 'mixed',
        sourcedGuidance:
          'Aragon et al. (ISSN, 2017) report that simultaneous fat loss and lean mass gain (body recomposition) is well documented in novices, detrained individuals returning to lifting, and individuals with higher baseline body fat when resistance training is paired with high protein intake near maintenance or a slight deficit. In contrast, leaner and more experienced resistance-trained lifters typically achieve faster hypertrophy in a controlled hypercaloric surplus (lean bulk) because muscle accretion slows without extra energy.',
        generalExplanation:
          'Choosing between a lean bulk and body recomposition depends on current body composition, training age, and priority. If you are already lean or underweight relative to your goal weight and want maximum muscle and strength growth, a controlled lean bulk (+200 to +350 kcal/day, gaining roughly 0.2%–0.4% body weight per week) produces stronger gym progression than spinning wheels at maintenance. If you are a beginner or intermediate lifter carrying moderate extra waist fat who wants to look leaner while gaining strength, body recomposition (eating near maintenance or a small 150–250 kcal deficit with 1.8–2.2 g/kg protein and progressive lifting) is highly effective—just measure progress via waist circumference, strength logs, and photos rather than scale weight alone.',
      },
      {
        sectionTitle: 'Cutting Without Losing Hard-Earned Muscle',
        contentType: 'mixed',
        sourcedGuidance:
          'ISSN guidance (2017) highlights three pillars for preserving lean body mass during a cutting phase: maintaining heavy/challenging resistance training stimulus, elevating dietary protein intake (often 1.8–2.4 g/kg/day for lean lifters), and keeping the caloric deficit moderate rather than extreme.',
        generalExplanation:
          'During a cut, avoid switching solely to high-rep light weights or excessive cardio at the expense of lifting intensity. Keeping compound lift loads challenging signals the body to retain muscle tissue while the moderate calorie deficit removes stored body fat.',
      },
    ],
  },

  // 8. Pre-Workout and Post-Workout Nutrition
  {
    docId: 'kb-workout-nutrition-timing-issn-acsm',
    title: 'Pre-Workout and Post-Workout Nutrition Timing',
    category: 'Workout Nutrition Timing',
    organization: 'ISSN & ACSM/AND/DC',
    reference:
      'ISSN Position Stand: Nutrient Timing, Kerksick et al., JISSN 14:33 (2017); ACSM/AND/DC Joint Position Statement: Nutrition and Athletic Performance (2016).',
    referenceUrl: 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0189-4',
    publicationYear: '2016 / 2017',
    version: 'FitMind-KB-v1.0',
    tags: [
      'pre-workout',
      'post-workout',
      'nutrient timing',
      'before workout',
      'after workout',
      'anabolic window',
      'glycogen',
      'carbs',
      'protein',
    ],
    sections: [
      {
        sectionTitle: 'Pre-Workout Fueling Window and Digestive Comfort',
        contentType: 'mixed',
        sourcedGuidance:
          'Both ACSM/AND/DC (2016) and the ISSN Position Stand on Nutrient Timing (Kerksick et al., 2017) recommend consuming a carbohydrate-containing meal with moderate protein and relatively lower fat and fiber 1–4 hours prior to exercise (roughly 1–4 g carbohydrate/kg depending on timing and session duration) to top off glycogen stores, sustain blood glucose, and minimize gastrointestinal discomfort.',
        generalExplanation:
          'Match meal size to how soon you train. With 2–3 hours before lifting or running, eat a balanced meal such as rice or chapati with lean protein (chicken, eggs, paneer, or dal) and moderate vegetables. With only 30–60 minutes before training, choose easily digestible carbohydrates plus optional light protein—such as 1–2 bananas, a small bowl of oats, toast with honey, or idli—and avoid heavy fried or very high-fiber foods that sit heavily in the stomach during squats or cardio.',
      },
      {
        sectionTitle: 'Post-Workout Recovery Nutrition and Total Daily Intake Priority',
        contentType: 'mixed',
        sourcedGuidance:
          'The ISSN Nutrient Timing Position Stand (2017) clarifies that total daily protein and energy intake are the primary drivers of long-term body composition and performance. Consuming approximately 20–40 g of high-quality protein (0.25–0.4 g/kg) within roughly 2 hours after resistance exercise supports muscle protein synthesis, and co-ingesting carbohydrates accelerates muscle glycogen resynthesis—especially important when training fasted or performing multiple sessions within 24 hours.',
        generalExplanation:
          'You do not need to panic about a rigid 30-minute "anabolic window" if you ate a protein-rich pre-workout meal 1–3 hours beforehand. Aim to have a complete post-workout meal or shake containing 25–40 g protein plus complex carbs and fluids within 1–2 hours after training so recovery, soreness management, and readiness for the next session stay high.',
      },
    ],
  },

  // 9. Recovery, Sleep, and Rest Days
  {
    docId: 'kb-recovery-sleep-aasm-nsca',
    title: 'Recovery, Sleep Duration, Rest Days, and Overreaching Prevention',
    category: 'Recovery & Sleep',
    organization: 'AASM / SRS & NSCA',
    reference:
      'Watson et al., Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society: Recommended Amount of Sleep for a Healthy Adult, Sleep 38(6), 843–844 (2015); NSCA Recovery Principles.',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26039963/',
    publicationYear: '2015',
    version: 'FitMind-KB-v1.0',
    tags: [
      'recovery',
      'sleep',
      'rest days',
      'soreness',
      'doms',
      'fatigue',
      'overtraining',
      'active recovery',
    ],
    sections: [
      {
        sectionTitle: 'Sleep Duration Recommendations and Muscular Recovery',
        contentType: 'mixed',
        sourcedGuidance:
          'The American Academy of Sleep Medicine and Sleep Research Society (AASM/SRS, 2015) recommend that adults aged 18–60 years sleep 7 or more hours per night on a regular basis to promote optimal health; consistently sleeping fewer than 7 hours is associated with impaired performance, higher injury/accident risk, and metabolic disruption. Adolescents generally require 8–10 hours per night.',
        generalExplanation:
          'Muscle tissue is stimulated in the gym but repaired and remodeled during sleep and rest days. Athletes training hard 4–6 days per week often feel and perform best at 7.5–9 hours of sleep. Practical sleep hygiene includes a consistent wake time, limiting caffeine within 6–8 hours of bedtime, dimming bright screens 30–60 minutes before bed, and keeping the sleeping environment cool and dark.',
      },
      {
        sectionTitle: 'Structuring Rest Days and Recognizing Accumulated Fatigue',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM and NSCA guidelines recommend spacing high-intensity resistance training for the same muscle group by at least 48 hours and incorporating at least 1–2 weekly rest or low-intensity active-recovery days.',
        generalExplanation:
          'Rest days do not have to mean complete immobility—light walking (6,000–10,000 easy steps), gentle mobility work, and stretching boost blood flow without adding muscular damage. Key signs you need extra recovery rather than more volume include declining bar speed or reps across multiple workouts, persistent poor sleep, elevated resting irritability, lingering joint pain, or unusually high perceived effort at normal warmup weights.',
      },
    ],
  },

  // 10. Hydration and General Fitness
  {
    docId: 'kb-hydration-general-fitness-acsm-who',
    title: 'Hydration Guidelines, Electrolytes, and Daily Activity Habits',
    category: 'Hydration & General Fitness',
    organization: 'ACSM, WHO & ICMR-NIN',
    reference:
      'ACSM Position Stand: Exercise and Fluid Replacement, Sawka et al., MSSE 39(2), 377–390 (2007); WHO Physical Activity Guidelines (2020); ICMR-NIN Dietary Guidelines for Indians.',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/17277604/',
    publicationYear: '2007 / 2020',
    version: 'FitMind-KB-v1.0',
    tags: [
      'hydration',
      'water',
      'electrolytes',
      'sweat',
      'steps',
      'general fitness',
      'sedentary',
      'daily activity',
    ],
    sections: [
      {
        sectionTitle: 'Pre-, During-, and Post-Exercise Fluid Replacement',
        contentType: 'mixed',
        sourcedGuidance:
          'The ACSM Position Stand on Exercise and Fluid Replacement (Sawka et al., 2007) notes that dehydration exceeding approximately 2% of body mass impairs aerobic exercise performance and cognitive focus, especially in warm environments. ACSM suggests slowly drinking roughly 5–7 mL/kg of body weight at least 4 hours before exercise to start euhydrated, replacing sweat losses steadily during prolonged sessions without overdrinking beyond sweat rate (to avoid exercise-associated hyponatremia), and consuming sodium-containing fluids or meals when sessions exceed ~60–90 minutes or involve heavy sweating.',
        generalExplanation:
          'A simple daily habit check is pale-straw urine color and steady intake across the day rather than chugging large volumes only at night. In warm or humid climates (such as much of India), adding a pinch of salt, lemon water with electrolytes, or buttermilk after heavy sweaty workouts helps restore sodium and fluid balance effectively.',
      },
      {
        sectionTitle: 'General Fitness, Daily Steps, and Sedentary Time Reduction',
        contentType: 'mixed',
        sourcedGuidance:
          'WHO 2020 Guidelines emphasize that doing some physical activity is better than none, recommending 150–300 minutes of moderate aerobic activity per week, 2+ days of full-body muscle strengthening, and actively limiting prolonged sedentary time.',
        generalExplanation:
          'Combining 3–4 structured workouts per week with consistent daily movement (such as 7,000–10,000 steps/day, short post-meal walks, and periodic standing breaks) meaningfully improves cardiovascular fitness, insulin sensitivity, and calorie expenditure without adding heavy recovery stress.',
      },
    ],
  },

  // 11. Strength and Endurance Training
  {
    docId: 'kb-strength-endurance-acsm-nsca',
    title: 'Strength Development, Aerobic Endurance, and Concurrent Training',
    category: 'Strength & Endurance',
    organization: 'ACSM & NSCA',
    reference:
      'ACSM Position Stand: Progression Models in Resistance Training (2009); NSCA Essentials of Strength Training and Conditioning (4th ed.); WHO Physical Activity Guidelines (2020).',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    publicationYear: '2009 / 2016 / 2020',
    version: 'FitMind-KB-v1.0',
    tags: [
      'strength',
      'endurance',
      'cardio',
      'hiit',
      'zone 2',
      'concurrent training',
      '1rm',
      'power',
      'stamina',
    ],
    sections: [
      {
        sectionTitle: 'Maximal Strength Programming vs. Muscular Endurance Programming',
        contentType: 'mixed',
        sourcedGuidance:
          'ACSM (2009) specifies that maximal strength adaptations rely on heavier relative loads (typically 80%–100% 1RM for trained individuals, ~1–6 reps per set, with 2–5 minutes rest between heavy compound sets), whereas local muscular endurance emphasizes lighter-to-moderate loads (~40%–65% 1RM for 15+ repetitions) with shorter rest intervals (30–90 seconds).',
        generalExplanation:
          'For strength-focused users, prioritizing big compound lifts early in the session while fresh, taking full 2.5–4 minute rests between top sets, and keeping bar speed crisp yields better force gains than rushing with short rests. For endurance-focused users, pairing 2–3 weekly aerobic base sessions (conversational pace / Zone 2) with 1 structured tempo or interval session and 2 supportive strength sessions builds stamina while protecting tendons and joints.',
      },
      {
        sectionTitle: 'Combining Strength and Cardio (Concurrent Training)',
        contentType: 'mixed',
        sourcedGuidance:
          'NSCA concurrent training guidelines indicate that high volumes of intense endurance running performed immediately before heavy lower-body lifting can blunt strength and hypertrophy output through acute fatigue and overlapping recovery demands.',
        generalExplanation:
          'To get the best of both worlds, separate intense lifting and hard cardio by at least 6 hours or place them on alternate days when possible. If you must combine them in one visit, perform your primary priority first (usually resistance training before cardio for muscle/strength goals) and keep post-lifting cardio low-impact and moderate.',
      },
    ],
  },

  // 12. Fitness Safety, Youth Guidelines & Medical Warning Signs
  {
    docId: 'kb-safety-medical-youth-acsm-who',
    title: 'Exercise Safety, Medical Red Flags, and Under-18 Nutrition Rules',
    category: 'Safety & Medical Guidance',
    organization: 'ACSM & World Health Organization (WHO)',
    reference:
      'Riebe et al., Updating ACSM Recommendations for Exercise Preparticipation Health Screening, MSSE 47(11), 2473–2479 (2015); WHO Guidelines on Physical Activity for Children and Adolescents (2020).',
    referenceUrl: 'https://pubmed.ncbi.nlm.nih.gov/26473759/',
    publicationYear: '2015 / 2020',
    version: 'FitMind-KB-v1.0',
    tags: [
      'safety',
      'injury',
      'pain',
      'chest pain',
      'dizziness',
      'medical',
      'doctor',
      'under 18',
      'teen',
      'youth',
      'warning signs',
    ],
    sections: [
      {
        sectionTitle: 'Medical Warning Signs Requiring Immediate Stop & Professional Evaluation',
        contentType: 'sourced_guideline',
        sourcedGuidance:
          'ACSM Preparticipation Health Screening Guidelines (Riebe et al., 2015) identify major signs or symptoms suggestive of cardiovascular, metabolic, or renal disease—including chest pain or pressure during exertion, unexplained shortness of breath at rest or mild exertion, dizziness or syncope (fainting), palpitations or tachycardia, ankle edema, intermittent claudication, or unusual fatigue—as reasons to discontinue exercise immediately and seek medical clearance from a qualified physician before resuming.',
        generalExplanation:
          'Sharp, shooting, or localized joint pain, numbness/tingling, swelling, or pain that worsens across warm-up sets is never "normal soreness." Stop the aggravating movement right away and consult a physician or licensed physical therapist rather than training through acute injury. FitMind AI provides educational fitness guidance only and never diagnoses medical conditions or replaces qualified healthcare professionals.',
      },
      {
        sectionTitle: 'Youth and Adolescent (Under-18) Safety Rules',
        contentType: 'mixed',
        sourcedGuidance:
          'WHO 2020 Guidelines for children and adolescents (ages 5–17) recommend an average of 60 minutes per day of moderate-to-vigorous physical activity, incorporating muscle- and bone-strengthening activities at least 3 days per week, alongside adequate sleep and balanced nutrition to support healthy growth and development.',
        generalExplanation:
          'For users under 18 years old, FitMind AI enforces Youth Safety Mode: never prescribe restrictive calorie deficits, extreme fat-loss diets, aggressive weight-loss rates, or unsupervised maximal 1RM testing. Training should prioritize movement quality, bodyweight/light-resistance technique, enjoyable sports/activity, 8–10 hours of sleep, and nourishing whole-food meals—with any specific body-weight or nutrition concerns guided by a parent/guardian, pediatrician, or registered dietitian.',
      },
    ],
  },
];

export function estimateTokenCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Standard English approximation: ~1.3 tokens per word
  return Math.max(1, Math.round(words * 1.3));
}

export function computeDocumentHash(doc: FitnessKnowledgeDocument): string {
  const canonical = JSON.stringify({
    docId: doc.docId,
    title: doc.title,
    category: doc.category,
    organization: doc.organization,
    reference: doc.reference,
    referenceUrl: doc.referenceUrl,
    publicationYear: doc.publicationYear,
    version: doc.version,
    tags: doc.tags,
    sections: doc.sections,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  return normalized
    .split(/(?<=[.!?])\s+(?=[A-Z0-9\[(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Splits a single authorized knowledge document into ~300–500 token overlapping chunks
 * while preserving document title, section, category, and full source provenance metadata.
 */
export function chunkKnowledgeDocument(
  doc: FitnessKnowledgeDocument,
  options: ChunkingOptions = {}
): KnowledgeChunk[] {
  const targetTokens = options.targetTokens ?? 380;
  const maxTokens = options.maxTokens ?? 480;
  const overlapTokens = options.overlapTokens ?? 60;
  const contentHash = computeDocumentHash(doc);

  const chunks: KnowledgeChunk[] = [];
  let chunkIndex = 0;

  for (const section of doc.sections) {
    const formattedBlock = [
      `Document: ${doc.title} (${doc.organization}, ${doc.publicationYear})`,
      `Category: ${doc.category} | Section: ${section.sectionTitle}`,
      `[Sourced Guideline]: ${section.sourcedGuidance.trim()}`,
      `[General Explanation]: ${section.generalExplanation.trim()}`,
    ].join('\n');

    const totalTokens = estimateTokenCount(formattedBlock);
    if (totalTokens <= maxTokens) {
      chunks.push({
        chunkId: `${doc.docId}__chunk_${chunkIndex}`,
        docId: doc.docId,
        chunkIndex,
        title: doc.title,
        section: section.sectionTitle,
        category: doc.category,
        organization: doc.organization,
        reference: doc.reference,
        referenceUrl: doc.referenceUrl,
        publicationYear: doc.publicationYear,
        version: doc.version,
        contentType: section.contentType,
        contentHash,
        tokenEstimate: totalTokens,
        text: formattedBlock,
        tags: doc.tags,
      });
      chunkIndex += 1;
      continue;
    }

    // Split longer sections along sentence boundaries into targetTokens–maxTokens windows with overlap
    const sentences = [
      ...splitIntoSentences(`[Sourced Guideline]: ${section.sourcedGuidance}`),
      ...splitIntoSentences(`[General Explanation]: ${section.generalExplanation}`),
    ];

    const headerPrefix = `Document: ${doc.title} (${doc.organization}, ${doc.publicationYear})\nCategory: ${doc.category} | Section: ${section.sectionTitle}\n`;
    const headerTokens = estimateTokenCount(headerPrefix);

    let cursor = 0;
    while (cursor < sentences.length) {
      const selected: string[] = [];
      let runningTokens = headerTokens;
      let idx = cursor;

      while (idx < sentences.length) {
        const nextTokens = estimateTokenCount(sentences[idx]);
        if (
          selected.length > 0 &&
          (runningTokens + nextTokens > maxTokens || runningTokens >= targetTokens)
        ) {
          break;
        }
        selected.push(sentences[idx]);
        runningTokens += nextTokens;
        idx += 1;
      }

      const body = selected.join(' ');
      const fullText = `${headerPrefix}${body}`;
      chunks.push({
        chunkId: `${doc.docId}__chunk_${chunkIndex}`,
        docId: doc.docId,
        chunkIndex,
        title: doc.title,
        section: section.sectionTitle,
        category: doc.category,
        organization: doc.organization,
        reference: doc.reference,
        referenceUrl: doc.referenceUrl,
        publicationYear: doc.publicationYear,
        version: doc.version,
        contentType: section.contentType,
        contentHash,
        tokenEstimate: estimateTokenCount(fullText),
        text: fullText,
        tags: doc.tags,
      });
      chunkIndex += 1;

      if (idx >= sentences.length) break;

      // Step backward by ~overlapTokens sentences for smooth semantic continuity
      let backTokens = 0;
      let nextCursor = idx;
      while (nextCursor > cursor + 1 && backTokens < overlapTokens) {
        nextCursor -= 1;
        backTokens += estimateTokenCount(sentences[nextCursor]);
      }
      cursor = nextCursor === cursor ? idx : nextCursor;
    }
  }

  return chunks;
}

/**
 * Ingests all authorized knowledge documents into deduplicated, metadata-rich chunks.
 */
export function ingestKnowledgeDocuments(
  docs: FitnessKnowledgeDocument[] = FITNESS_KNOWLEDGE_DOCUMENTS,
  options?: ChunkingOptions
): KnowledgeChunk[] {
  const seenDocIds = new Set<string>();
  const allChunks: KnowledgeChunk[] = [];

  for (const doc of docs) {
    if (seenDocIds.has(doc.docId)) continue;
    seenDocIds.add(doc.docId);
    allChunks.push(...chunkKnowledgeDocument(doc, options));
  }

  return allChunks;
}
