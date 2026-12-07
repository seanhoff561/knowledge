"""Builds data/models/body.json, body-shape.json and heart-shape.json, the 3D body used by the Learn quizzes.

Source: BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International.
https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
Put these in tools/cache/body/ first: partof_BP3D_4.0_obj_99.zip, isa_BP3D_4.0_obj_99.zip and names.json
(names.json is {file id: [set, English name, volume in cm3]}, read from the header of every .obj).

The 2,234 pieces are merged into named parts and simplified. The -shape files hold, in base64, for each part in turn, its points
(three int16 each, in tenths of a millimetre) and then its triangles (three uint16 each).

Run: python -I tools/build_body.py
"""
import base64
import json
import os
import re
import site
import sys
import zipfile

sys.path.append(site.getusersitepackages())   # -I leaves it out
import numpy as np  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'cache', 'body')
OUT = os.path.join(ROOT, 'data', 'models')

# id, name typed or shown, body system, 1 = main part / 2 = more detail / 0 = shown but not asked, cell in mm, pattern, what it does
P = [
    # bones
    ('skull', 'Skull', 'bone', 1, 6.5, r'^(left |right )?(frontal bone|parietal bone|temporal bone|occipital bone|sphenoid bone|ethmoid|maxilla|zygomatic bone|nasal bone|lacrimal bone|palatine bone|vomer|inferior nasal concha)$', 'Protects the brain and holds the eyes and ears in place. It is made of 22 bones, most of them locked together by seams.'),
    ('jaw', 'Jawbone', 'bone', 2, 4, r'^mandible$', 'The only bone of the skull that moves freely. Its proper name is the mandible.'),
    ('hyoid', 'Hyoid bone', 'bone', 2, 2, r'hyoid bone', 'A small horseshoe in the throat that anchors the tongue. It is held up by muscles and ligaments and touches no other bone.'),
    ('neckv', 'Cervical vertebrae', 'bone', 2, 5, r'^(atlas|axis|\w+ cervical vertebra)$', 'The seven bones of the neck. Giraffes have seven too, only much longer.'),
    ('thorv', 'Thoracic vertebrae', 'bone', 2, 6, r'^\w+ thoracic vertebra$', 'The twelve vertebrae of the upper back. Each one carries a pair of ribs.'),
    ('lumbv', 'Lumbar vertebrae', 'bone', 2, 6.5, r'^\w+ lumbar vertebra$', 'The five largest vertebrae, in the lower back. They carry most of the weight of the upper body.'),
    ('disks', 'Spinal disks', 'bone', 2, 6, r'intervertebral disk', 'Cushions of cartilage between the vertebrae. They lose a little water during the day, so you are slightly shorter in the evening.'),
    ('sacrum', 'Sacrum', 'bone', 2, 5, r'^sacrum$', 'Five vertebrae that fuse into one triangle by early adulthood. It joins the spine to the pelvis.'),
    ('ribs', 'Ribs', 'bone', 1, 6.5, r' rib$', 'Twelve pairs that shield the heart and lungs and lift with every breath.'),
    ('ribcart', 'Rib cartilage', 'bone', 2, 4, r'costal cartilage', 'Joins the ribs to the breastbone and bends, which lets the chest expand.'),
    ('sternum', 'Breastbone', 'bone', 1, 4, r'^(manubrium|body of sternum|xiphoid process)$', 'Also called the sternum. CPR works by pressing it down to squeeze the heart behind it.'),
    ('clavicle', 'Collarbone', 'bone', 1, 3.5, r'clavicle$', 'Also called the clavicle. It is the only bony link between the arm and the trunk, and one of the bones people break most.'),
    ('scapula', 'Shoulder blade', 'bone', 1, 6, r'scapula$', 'Also called the scapula. It slides over the ribs, which gives the arm its huge range of movement.'),
    ('humerus', 'Humerus', 'bone', 1, 6, r'humerus$', 'The bone of the upper arm. Its round head sits in the shoulder’s ball-and-socket joint.'),
    ('radius', 'Radius', 'bone', 2, 3.5, r'^(left|right) radius$', 'The forearm bone on the thumb side. It rolls over the ulna when you turn your palm down.'),
    ('ulna', 'Ulna', 'bone', 2, 3.5, r'^(left|right) ulna$', 'The forearm bone on the little-finger side. Its top end is the point of your elbow.'),
    ('carpals', 'Wrist bones', 'bone', 2, 3, r'^(left |right )?(scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$', 'Eight small bones in each wrist, called the carpals.'),
    ('metacarp', 'Palm bones', 'bone', 2, 3.2, r'metacarpal bone$', 'Five in each hand, called the metacarpals. Their far ends are your knuckles.'),
    ('fingers', 'Finger bones', 'bone', 2, 2.8, r'phalanx .*(finger|thumb)', 'Called phalanges: three in each finger and two in the thumb.'),
    ('pelvis', 'Pelvis', 'bone', 1, 5, r'hip bone$', 'Carries the body’s weight from the spine to the legs. Walking upright made ours short and bowl-shaped compared with other apes.'),
    ('femur', 'Femur', 'bone', 1, 6.5, r'femur$', 'The thigh bone, the longest and strongest in the body: about a quarter of your height.'),
    ('patella', 'Kneecap', 'bone', 1, 3.5, r'patella$', 'Also called the patella. It works like a pulley, giving the thigh muscles more leverage to straighten the knee.'),
    ('tibia', 'Tibia', 'bone', 1, 6, r'^(left|right) tibia$', 'The shinbone. It carries nearly all the weight below the knee.'),
    ('fibula', 'Fibula', 'bone', 2, 3.5, r'^(left|right) fibula$', 'The thin outer bone of the lower leg. Its bottom end is the bump on the outside of your ankle.'),
    ('heel', 'Heel bone', 'bone', 2, 3.5, r'calcaneus$', 'Also called the calcaneus. It is the first thing to hit the ground when you walk.'),
    ('tarsals', 'Ankle bones', 'bone', 2, 4, r'(talus|cuboid bone|cuneiform bone|navicular bone of (left|right) foot)$', 'With the heel bone they make up the seven tarsals, part of the arch of the foot.'),
    ('metatars', 'Metatarsals', 'bone', 2, 3.6, r'metatarsal bone$', 'The five long bones of the foot, which push off at the end of each step.'),
    ('toes', 'Toe bones', 'bone', 2, 2.8, r'phalanx .*toe', 'Called phalanges, like the finger bones. The big toe has two and the others three.'),
    # muscles
    ('trapezius', 'Trapezius', 'muscle', 2, 9, r'trapezius', 'The large kite-shaped muscle of the upper back and neck. It shrugs the shoulders.'),
    ('scm', 'Sternocleidomastoid', 'muscle', 2, 6, r'sternocleidomastoid', 'The cord at the side of the neck that stands out when you turn your head.'),
    ('deltoid', 'Deltoid', 'muscle', 1, 6.5, r'deltoid$', 'The shoulder muscle. It lifts the arm out to the side.'),
    ('pecs', 'Pectoralis major', 'muscle', 1, 8, r'pectoralis major', 'The chest muscle. It pulls the arms forwards and together, as in a push-up.'),
    ('serratus', 'Serratus anterior', 'muscle', 2, 10, r'serratus anterior', 'Wraps the side of the ribs and pushes the shoulder blade forwards, as in a punch.'),
    ('cuff', 'Rotator cuff', 'muscle', 2, 6, r'(infraspinatus|supraspinatus|subscapularis|teres minor)', 'Four muscles around the shoulder blade that hold the ball of the shoulder in its shallow socket.'),
    ('biceps', 'Biceps', 'muscle', 1, 5, r'biceps brachii', 'Bends the elbow and turns the palm up. Muscles only pull, so it needs the triceps to undo its work.'),
    ('triceps', 'Triceps', 'muscle', 1, 5.5, r'triceps brachii', 'Straightens the elbow. It is bigger than the biceps and does the work in a push-up.'),
    ('forearm', 'Forearm muscles', 'muscle', 2, 7.5, r'(brachioradialis|carpi (radialis|ulnaris)|flexor digitorum (superficialis|profundus)|extensor digitorum$|extensor digiti minimi|palmaris longus|pollicis longus|extensor indicis|pronator|supinator$|anconeus|extensor pollicis brevis)', 'They move the fingers from a distance through long tendons. Wiggle your fingers and watch your forearm.'),
    ('intercost', 'Muscles between the ribs', 'muscle', 2, 11, r'^(external|internal) intercostal muscle$', 'Called the intercostals. They lift the rib cage to help you breathe in; on spare ribs, they are the meat.'),
    ('obliques', 'External obliques', 'muscle', 2, 12, r'external oblique', 'The outer muscles at the sides of the belly. They twist and bend the trunk.'),
    ('erector', 'Erector spinae', 'muscle', 2, 9, r'(iliocostalis|longissimus|^(left |right )?spinalis)', 'Long muscles on both sides of the spine that hold you upright.'),
    ('diaphragm', 'Diaphragm', 'muscle', 1, 9, r'^diaphragm$', 'A dome under the lungs. When it flattens, the chest gets bigger and air flows in. Hiccups are its sudden spasms.'),
    ('psoas', 'Hip flexors', 'muscle', 2, 7, r'(psoas major|iliacus)$', 'The psoas and iliacus lift the thigh when you climb stairs. The psoas is the only muscle that joins the spine directly to the leg.'),
    ('glutmax', 'Gluteus maximus', 'muscle', 1, 7, r'gluteus maximus', 'The largest muscle in the body. It straightens the hip for climbing, running and standing up.'),
    ('glutmed', 'Gluteus medius', 'muscle', 2, 7, r'gluteus medius', 'At the side of the hip. It keeps the pelvis level each time you stand on one leg, which is every step.'),
    ('quads', 'Quadriceps', 'muscle', 1, 9, r'(rectus femoris|vastus (lateralis|medialis|intermedius))', 'Four muscles at the front of the thigh that straighten the knee.'),
    ('sartorius', 'Sartorius', 'muscle', 2, 6, r'sartorius', 'The longest muscle in the body, a strap that crosses the thigh. It helps you sit cross-legged.'),
    ('adductors', 'Adductors', 'muscle', 2, 8, r'(adductor (longus|brevis|magnus|minimus)|gracilis|pectineus)$', 'The inner thigh muscles, which pull the legs together. Riders grip a horse with them.'),
    ('hams', 'Hamstrings', 'muscle', 1, 8.5, r'(biceps femoris|semitendinosus|semimembranosus)', 'At the back of the thigh. They bend the knee and are easily pulled in a sprint.'),
    ('calf', 'Calf muscle', 'muscle', 1, 7, r'gastrocnemius', 'Also called the gastrocnemius. It lifts the heel and, by squeezing the veins, helps push blood back up to the heart.'),
    ('soleus', 'Soleus', 'muscle', 2, 7, r'soleus', 'Lies under the calf muscle. It works almost all the time you stand, so it hardly tires.'),
    ('tibant', 'Tibialis anterior', 'muscle', 2, 5.5, r'tibialis anterior', 'The muscle beside the shinbone that lifts the foot so your toes clear the ground.'),
    ('achilles', 'Achilles tendon', 'muscle', 1, 4.5, r'calcaneal tendon', 'The thickest tendon in the body. It joins the calf to the heel and stores energy like a spring when you run.'),
    ('handm', 'Muscles of the hand', 'muscle', 0, 5, r'(hand$|pollicis brevis|adductor pollicis|opponens pollicis|of (left|right) hand$)', ''),
    ('footm', 'Muscles of the foot', 'muscle', 0, 8.5, r'(hallucis|digitorum (longus|brevis)|fibularis|tibialis posterior|plantaris|popliteus|abductor digiti minimi of (left|right) foot)', ''),
    # blood
    ('heart', 'Heart', 'blood', 1, 5, r'^(wall of (left|right) atrium|wall of ventricle)$', 'Pumps about five litres of blood a minute at rest, which is all the blood you have. It beats around 100,000 times a day.'),
    ('aorta', 'Aorta', 'blood', 1, 3.2, r'^(ascending aorta|arch of aorta|descending thoracic aorta|abdominal aorta)$', 'The largest artery. It arches out of the heart like a walking stick and runs down in front of the spine.'),
    ('cava', 'Venae cavae', 'blood', 1, 3.2, r'vena cava$', 'The two largest veins. The upper one drains the head and arms and the lower one the rest; both empty into the heart.'),
    ('pulart', 'Pulmonary arteries', 'blood', 2, 3, r'^(pulmonary trunk|(left|right) pulmonary artery)$', 'Carry used blood from the heart to the lungs. They are the only arteries in an adult whose blood is low in oxygen.'),
    ('pulvein', 'Pulmonary veins', 'blood', 2, 2, r'pulmonary vein$', 'Bring fresh blood back from the lungs to the heart, so they are the only veins rich in oxygen.'),
    ('carotid', 'Carotid arteries', 'blood', 1, 2, r'carotid artery$', 'Feed the brain. You can feel one beating beside your windpipe.'),
    ('jugular', 'Jugular veins', 'blood', 2, 2, r'jugular vein$', 'Drain blood from the brain back towards the heart.'),
    ('femart', 'Femoral arteries', 'blood', 2, 2.8, r'^(left|right) (femoral|external iliac) artery$', 'The main supply to the legs. Doctors often reach the heart by threading a fine tube up from here.'),
    ('femvein', 'Femoral veins', 'blood', 2, 2.8, r'^(left|right) (femoral|external iliac) vein$', 'The main way back from the legs. Valves inside stop the blood from falling.'),
    ('renart', 'Renal arteries', 'blood', 2, 2, r'^(left|right) renal artery$', 'Carry about a fifth of the heart’s output to the kidneys to be cleaned.'),
    ('arteries', 'Other arteries', 'blood', 0, 4.4, r'arter(y|ies)', ''),
    ('veins', 'Other veins', 'blood', 0, 4.6, r'vein', ''),
    # breathing
    ('larynx', 'Voice box', 'breath', 1, 2.2, r'(thyroid cartilage|cricoid cartilage|arytenoid cartilage)$', 'Also called the larynx. Folds inside it vibrate as air passes; its front edge is the Adam’s apple.'),
    ('epiglottis', 'Epiglottis', 'breath', 2, 1.6, r'^epiglottis$', 'A flap that tips over the windpipe when you swallow, so food goes the other way.'),
    ('trachea', 'Windpipe', 'breath', 1, 2.4, r'^trachea$', 'Also called the trachea. Rings of cartilage hold it open.'),
    ('bronchi', 'Main bronchi', 'breath', 2, 2.4, r'main bronchus', 'The two branches of the windpipe. The right one is wider and steeper, so swallowed-the-wrong-way peanuts usually end up there.'),
    ('lungs', 'Lungs', 'breath', 1, 2.7, r'bronchial tree$', 'Air reaches some 480 million tiny sacs, with a surface of roughly half a tennis court or more. The model shows the branching airways inside, without the spongy tissue around them.'),
    # digestion
    ('teeth', 'Teeth', 'food', 1, 2.1, r' tooth$', 'An adult has up to 32. Their enamel is the hardest substance in the body, and it cannot grow back.'),
    ('tongue', 'Tongue', 'food', 1, 2.6, r'^tongue$', 'Muscles that move food, taste it and shape speech.'),
    ('saliva', 'Salivary glands', 'food', 2, 2.2, r'(submandibular|sublingual) gland$', 'Make about a litre of saliva a day. It wets food and starts to break down starch. The model shows two of the three main pairs.'),
    ('esophagus', 'Esophagus', 'food', 1, 2.8, r'^esophagus$', 'Squeezes food down in waves, so you can swallow lying down, or in space.'),
    ('liver', 'Liver', 'food', 1, 8, r'(hepatovenous segment|^caudate lobe of liver$)', 'The largest internal organ, with hundreds of jobs: it stores sugar, makes bile and breaks down poisons. It can grow back after part is removed.'),
    ('gallbladder', 'Gallbladder', 'food', 1, 2.6, r'^gallbladder$', 'Stores bile from the liver and squeezes it out when you eat fat. You can live without it.'),
    ('stomach', 'Stomach', 'food', 1, 4, r'^stomach$', 'Churns food in strong acid and kills most germs. Its lining replaces itself every few days so that it does not digest itself.'),
    ('pancreas', 'Pancreas', 'food', 1, 4, r'^(pancreas|parenchyma of pancreas)$', 'Makes juices that digest food, and also insulin, which controls blood sugar.'),
    ('duodenum', 'Duodenum', 'food', 2, 3, r'^duodenum$', 'The first 25 cm of the small intestine, where bile and pancreatic juice meet the food.'),
    ('smallint', 'Small intestine', 'food', 1, 5.2, r'part of (jejunum|ileum)$', 'Around six metres long and folded up. Most of what you eat enters the blood here.'),
    ('colon', 'Large intestine', 'food', 1, 6, r'^((ascending|transverse|descending) colon|ileocecal junction)$', 'Takes back water and houses trillions of bacteria that feed on fibre.'),
    ('appendix', 'Appendix', 'food', 1, 1.8, r'^appendix$', 'A small pouch at the start of the large intestine. It may shelter useful bacteria, and is removed if it becomes infected.'),
    ('rectum', 'Rectum', 'food', 2, 3.2, r'^rectum$', 'The last section, which holds waste until it leaves the body.'),
    # urine
    ('kidneys', 'Kidneys', 'urine', 1, 3.4, r'^(left|right) kidney$', 'Filter about 180 litres of fluid a day and return nearly all of it. The rest is urine.'),
    ('ureters', 'Ureters', 'urine', 2, 1.8, r'ureter$', 'Thin tubes that squeeze urine from the kidneys down to the bladder.'),
    ('bladder', 'Bladder', 'urine', 1, 3, r'^urinary bladder$', 'Stretches to hold about half a litre. Sensors in its wall tell the brain when it is filling up.'),
    # nerves
    ('frontal', 'Frontal lobe', 'nerve', 2, 5, r'(frontal gyrus|precentral gyrus|orbital gyrus)$', 'Planning, decisions, speech and control of movement. It is the last part of the brain to mature, in the mid-twenties.'),
    ('parietal', 'Parietal lobe', 'nerve', 2, 5, r'(postcentral gyrus|superior parietal lobule|angular gyrus|supramarginal gyrus)$', 'Touch, and the sense of where your body is in space.'),
    ('temporal', 'Temporal lobe', 'nerve', 2, 4.6, r'(temporal gyrus|fusiform gyrus|parahippocampal gyrus)$', 'Hearing, understanding speech, and recognizing faces and things.'),
    ('occipital', 'Occipital lobe', 'nerve', 2, 4.4, r'occipital lobe$', 'Sight. It is at the back of the head, as far from the eyes as it could be.'),
    ('callosum', 'Corpus callosum', 'nerve', 2, 3, r'^corpus callosum$', 'A bridge of some 200 million nerve fibres between the two halves of the brain.'),
    ('cingulate', 'Cingulate cortex', 'nerve', 0, 4.4, r'cingulate gyrus$', ''),
    ('thalamus', 'Thalamus', 'nerve', 2, 2, r'^(left|right) thalamus$', 'A relay: nearly everything you sense, apart from smell, passes through here on its way to the cortex.'),
    ('hypothal', 'Hypothalamus', 'nerve', 2, 1.4, r'hypothalamus$', 'About the size of an almond. It keeps watch over hunger, thirst, temperature and sleep, and directs the pituitary gland.'),
    ('hippoc', 'Hippocampus', 'nerve', 2, 1.8, r'hippocampus$', 'Turns experiences into lasting memories. It is named after the seahorse it looks like.'),
    ('amygdala', 'Amygdala', 'nerve', 2, 1.4, r'amygdala$', 'Flags what matters emotionally, especially danger.'),
    ('cerebellum', 'Cerebellum', 'nerve', 1, 4, r'^(left |right )?cerebellum$|cerebellum', 'Balance and smooth, well-timed movement. It is a tenth of the brain by size and holds most of its nerve cells.'),
    ('brainstem', 'Brainstem', 'nerve', 1, 3, r'(pons|midbrain|medulla oblongata)$', 'Joins the brain to the spinal cord and keeps you breathing without a thought.'),
    ('optic', 'Optic nerves', 'nerve', 2, 1.6, r'optic (nerve|chiasm|tract)$', 'Carry sight from the eyes. Half the fibres cross over on the way, so each side of the brain sees the opposite side of the world.'),
    # eye
    ('cornea', 'Cornea', 'eye', 2, 1.3, r'cornea$', 'The clear front window, which does about two thirds of the focusing. It has no blood vessels and takes oxygen straight from the air.'),
    ('iris', 'Iris', 'eye', 2, 1.1, r'iris$', 'The coloured ring. It widens or narrows the pupil, like the aperture of a camera.'),
    ('lens', 'Lens', 'eye', 2, 1.4, r'^(left|right) lens$|lens$', 'Changes shape to focus near or far. It stiffens with age, which is why most people need reading glasses after about 45.'),
    ('retina', 'Retina', 'eye', 2, 2.5, r'retina$', 'Over 100 million cells that turn light into nerve signals, like the sensor in a camera. The picture on it is upside down.'),
    ('sclera', 'White of the eye', 'eye', 2, 2.6, r'sclera$', 'Also called the sclera. Ours is large and pale compared with other apes’, which makes it easy to see where someone is looking.'),
    ('eyemus', 'Eye muscles', 'eye', 2, 2, r'^(left |right )?(superior|inferior|medial|lateral) rectus$|rectus of (left|right) eye|^(left |right )?(superior|inferior) oblique$', 'Six for each eye. They make several quick jumps a second while you read.'),
    # glands
    ('pituitary', 'Pituitary gland', 'gland', 1, 1, r'^pituitary gland$', 'The size of a pea. It sends out hormones that control growth and the other glands.'),
    ('pineal', 'Pineal gland', 'gland', 2, .9, r'^pineal body$', 'Makes melatonin when it gets dark, which tells the body it is night.'),
    ('adrenal', 'Adrenal glands', 'gland', 1, 2.6, r'adrenal gland$', 'Sit on the kidneys and release adrenaline within seconds of a fright.'),
    # defence
    ('spleen', 'Spleen', 'immune', 1, 3.2, r'^spleen$', 'Filters the blood, removes worn-out red cells and keeps white cells ready to fight infection.'),
    ('thymus', 'Thymus', 'immune', 2, 2.8, r'lobe of thymus$', 'Trains the white cells called T cells. It is largest in childhood and slowly turns to fat.'),
    # skin
    ('skin', 'Skin', 'skin', 1, 12, r'^skin$', 'The largest organ: about two square metres, and several kilograms. It keeps water in and germs out, and cools you by sweating.'),
]
# the heart, opened up: its own finer pieces, kept apart from the rest
H = [
    ('h-ra', 'Right atrium', 'poor', 2.4, r'^cavity of right atrium$', 'Collects used blood from the whole body.'),
    ('h-rv', 'Right ventricle', 'poor', 2.6, r'^cavity of right ventricle$', 'Pushes used blood the short way to the lungs, so its wall is thin.'),
    ('h-la', 'Left atrium', 'rich', 2.4, r'^cavity of left atrium$', 'Collects fresh blood from the lungs.'),
    ('h-lv', 'Left ventricle', 'rich', 2.4, r'^cavity of left ventricle$', 'Pushes fresh blood around the whole body, so its wall is about three times thicker than the right one’s.'),
    ('h-tri', 'Tricuspid valve', 'poor', 2, r'tricuspid valve', 'Stops blood flowing back from the right ventricle to the right atrium. Its closing is part of the “lub” in a heartbeat.'),
    ('h-mit', 'Mitral valve', 'rich', 2, r'mitral valve', 'Stops blood flowing back from the left ventricle to the left atrium. It is named after a bishop’s hat, the mitre.'),
    ('h-pulv', 'Pulmonary valve', 'poor', 1.7, r'pulmonary valve', 'The way out of the right ventricle. With the aortic valve it makes the “dub” in a heartbeat.'),
    ('h-aov', 'Aortic valve', 'rich', 1.2, r'aortic valve', 'The way out of the left ventricle, opening about 100,000 times a day.'),
    ('h-aorta', 'Aorta', 'rich', 2.2, r'^(ascending aorta|arch of aorta)$', 'Carries fresh blood away to the whole body.'),
    ('h-pul', 'Pulmonary arteries', 'poor', 2.2, r'^(pulmonary trunk|(left|right) pulmonary artery)$', 'Carry used blood to the lungs. An artery is any vessel that leads away from the heart.'),
    ('h-pv', 'Pulmonary veins', 'rich', 1.7, r'pulmonary vein$', 'Bring fresh blood back from the lungs.'),
    ('h-svc', 'Superior vena cava', 'poor', 2, r'^superior vena cava$', 'Brings used blood from the head and arms.'),
    ('h-ivc', 'Inferior vena cava', 'poor', 2.4, r'^inferior vena cava$', 'Brings used blood from the belly and legs.'),
    ('h-cor', 'Coronary arteries', 'rich', 1.6, r'coronary artery', 'Feed the heart’s own muscle. When one is blocked, that is a heart attack.'),
    ('h-wall', 'Heart muscle', '', 4, r'^(wall of (left|right) atrium|wall of ventricle)$', ''),
]


def load(z, sid, fid):
    """Points and triangles of one .obj file."""
    v, f = [], []
    for line in z[sid].read('%s_BP3D_4.0_obj_99/%s.obj' % ('partof' if sid == 'par' else 'isa', fid)).decode('ascii', 'ignore').splitlines():
        if line.startswith('v '):
            v.append(line.split()[1:4])
        elif line.startswith('f '):
            i = [int(x.split('/')[0]) - 1 for x in line.split()[1:]]
            f += [(i[0], i[k], i[k + 1]) for k in range(1, len(i) - 1)]
    return np.array(v, float).reshape(-1, 3), np.array(f, int).reshape(-1, 3)


def normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], c)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def outer(v, f, h=3.0):
    """Only the outside of a hollow shell: the points that face the open air around it."""
    from scipy import ndimage
    lo = v.min(0) - 5 * h
    w = np.random.default_rng(1).dirichlet((1, 1, 1), (len(f), 24))
    q = np.einsum('ijk,ikl->ijl', w, v[f]).reshape(-1, 3)
    size = np.ceil((v.max(0) + 5 * h - lo) / h).astype(int)
    full = np.zeros(size, bool)
    i = ((q - lo) / h).astype(int)
    full[i[:, 0], i[:, 1], i[:, 2]] = True
    lab, _ = ndimage.label(~ndimage.binary_dilation(full, iterations=2))      # thick enough to close the mouth and nostrils
    air = ndimage.binary_dilation(lab == lab[0, 0, 0], iterations=3)
    i = ((v + normals(v, f) * h * 1.5 - lo) / h).astype(int)
    out = air[i[:, 0], i[:, 1], i[:, 2]]
    print('outer skin: %d of %d points' % (out.sum(), len(v)))
    return f[out[f].sum(1) >= 2]


def simplify(v, f, cell):
    """Snap points to one per cell, placed where it best fits the planes of the triangles around it.
    The two faces of a thin sheet stay apart: a cell whose points face opposite ways gets two points."""
    key = np.floor(v / cell).astype(np.int64)
    _, g = np.unique(key, axis=0, return_inverse=True)
    g = g.ravel()
    n = g.max() + 1
    nr = normals(v, f)
    C = np.zeros((n, 3, 3))
    np.add.at(C, g, nr[:, :, None] * nr[:, None, :])
    ax = np.linalg.eigh(C)[1][:, :, 2]               # the way most of the cell's points face, or face away from
    side = (nr * ax[g]).sum(1) > 0
    a_, b_ = np.zeros((n, 3)), np.zeros((n, 3))
    np.add.at(a_, g[side], nr[side])
    np.add.at(b_, g[~side], nr[~side])
    la, lb = np.linalg.norm(a_, axis=1), np.linalg.norm(b_, axis=1)
    two = ((a_ * b_).sum(1) < -.35 * la * lb) & (la > 0) & (lb > 0)
    _, g = np.unique(g * 2 + (side & two[g]), return_inverse=True)
    g = g.ravel()
    n = g.max() + 1
    cnt = np.bincount(g, minlength=n).astype(float)
    mid = np.stack([np.bincount(g, v[:, k], n) / cnt for k in range(3)], 1)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    nr = np.cross(b - a, c - a)
    area = np.linalg.norm(nr, axis=1)
    ok = area > 1e-9
    u = np.zeros_like(nr)
    u[ok] = nr[ok] / area[ok, None]
    A, B, w = np.zeros((n, 3, 3)), np.zeros((n, 3)), np.zeros(n)
    for k in range(3):
        c_ = g[f[:, k]]
        off = ((a - mid[c_]) * u).sum(1)             # distance of the plane from the cell's middle point
        np.add.at(A, c_, area[:, None, None] * u[:, :, None] * u[:, None, :])
        np.add.at(B, c_, area[:, None] * u * off[:, None])
        np.add.at(w, c_, area)
    w = np.maximum(w, 1e-9)
    A += (0.12 * w)[:, None, None] * np.eye(3)
    d = np.linalg.solve(A, B[:, :, None])[:, :, 0]
    L = np.linalg.norm(d, axis=1)
    p = mid + d * np.minimum(1, cell * .6 / np.maximum(L, 1e-9))[:, None]
    t = g[f]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    if not len(t):
        return np.zeros((0, 3)), np.zeros((0, 3), int)
    r = np.argmin(t, 1)                              # drop doubles that face the same way
    t = np.stack([t[np.arange(len(t)), (r + k) % 3] for k in range(3)], 1)
    t = np.unique(t, axis=0)
    used, idx = np.unique(t, return_inverse=True)
    return p[used], idx.reshape(-1, 3)


def main():
    names = json.load(open(os.path.join(CACHE, 'names.json'), encoding='utf-8'))
    for fid, x in names.items():                     # a few pieces have no name; their mirror image has
        twin = names.get(fid + 'M') or names.get(fid.rstrip('M'))
        if not x[1].strip() and twin:
            x[1] = twin[1]
    z = {'par': zipfile.ZipFile(os.path.join(CACHE, 'partof_BP3D_4.0_obj_99.zip')), 'isa': zipfile.ZipFile(os.path.join(CACHE, 'isa_BP3D_4.0_obj_99.zip'))}
    taken, blob, parts, at = set(), {'b': [], 'h': []}, [], {'b': 0, 'h': 0}
    tris = 0
    for row in [x + ('b',) for x in P] + [(h[0], h[1], h[2], 1 if h[2] else 0, h[3], h[4], h[5], 'h') for h in H]:
        pid, name, sy, lv, cell, rx, d, which = row
        vs, fs, base, got = [], [], 0, 0
        for fid, (sid, nm, vol) in names.items():
            if not re.search(rx, nm, re.I) or (which == 'b' and fid in taken):
                continue
            if pid in ('arteries', 'veins') and (vol < 2 or re.search(r'set of|segment|lobar|basal|lingular|epigastric|pulmonary|descending aorta|trunk of|trunk', nm, re.I)):
                continue
            if pid == 'cuff' and re.search('arter|vein|nerve', nm, re.I):
                continue
            v, f = load(z, sid, fid)
            if not len(f):
                continue
            if which == 'b':
                taken.add(fid)
            if pid == 'skin':                        # the outside only, with a plain front like a shop dummy's
                f = outer(v, f)
                x, u = np.abs(v[:, 0]), v[:, 2] - 850
                t = np.clip((-52 - u) / 112, 0, 1)
                top = 70 * (1 - t) + (6 + 1.2 * x) * t
                m = (x < 40) & (u < -52) & (u > -170) & (-v[:, 1] - 100 > top)
                v[m, 1] = -(top[m] + 100)
            v, f = simplify(v, f, cell)
            if pid == 'h-ivc' and len(f):            # only the top of it belongs with the heart
                keep = (v[f][:, :, 2] > 1130).all(1)
                f = f[keep]
            got += 1
            vs.append(v)
            fs.append(f + base)
            base += len(v)
        if not got:
            print('NOT FOUND', pid)
            continue
        v, f = np.concatenate(vs), np.concatenate(fs)
        used, idx = np.unique(f, return_inverse=True)
        v, f = v[used], idx.reshape(-1, 3)
        assert len(v) < 65536, pid
        q = np.stack([v[:, 0], v[:, 2] - 850, -v[:, 1] - 100], 1)     # x: their left, y: up, z: towards you
        q = np.round(q * 10).astype('<i2') if np.abs(q).max() < 3276 else np.round(q * 10 / 3).astype('<i2')
        k = 1 if np.abs(np.stack([v[:, 0], v[:, 2] - 850, -v[:, 1] - 100], 1)).max() < 3276 else 3
        raw = q.tobytes() + f.astype('<u2').tobytes()
        raw += b'\0' * (-len(raw) % 4)
        parts.append({'id': pid, 'n': name, 's': sy, 'l': lv, 'd': d, 'o': at[which], 'v': len(v), 't': len(f), **({'k': k} if k > 1 else {}), **({'m': 'heart'} if which == 'h' else {})})
        blob[which].append(raw)
        at[which] += len(raw)
        tris += len(f)
        print('%-11s %3d pieces %6d points %6d triangles  y %5.0f..%5.0f' % (pid, got, len(v), len(f), q[:, 1].min() * k / 10, q[:, 1].max() * k / 10))
    os.makedirs(OUT, exist_ok=True)
    for w, name in (('b', 'body-shape.json'), ('h', 'heart-shape.json')):
        with open(os.path.join(OUT, name), 'w', newline='\n') as fh:
            json.dump({'b64': base64.b64encode(b''.join(blob[w])).decode()}, fh)
    with open(os.path.join(OUT, 'body.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump({'credit': 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International', 'url': 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html', 'parts': parts}, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(parts), 'parts', tris, 'triangles', {k: round(x / 1e6, 2) for k, x in at.items()}, 'MB')


main()
