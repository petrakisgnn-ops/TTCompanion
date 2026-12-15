"""
D&D 2024 rules data for the truth oracle — taken from web sources, NOT from the app's data or code.

Every table here was read from the page named in SOURCES (D&D Beyond's official class pages for the
class tables where available, and the community 2024 wiki, dnd2024.wikidot.com, for subclasses,
species, backgrounds, feats and magic items). If a number here disagrees with the app, recheck the
page before deciding which one is wrong.
"""

WIKI = 'http://dnd2024.wikidot.com/'
DDB = 'https://www.dndbeyond.com/classes/'

ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha']

SKILLS = {
    'Acrobatics': 'dex', 'Animal Handling': 'wis', 'Arcana': 'int', 'Athletics': 'str', 'Deception': 'cha',
    'History': 'int', 'Insight': 'wis', 'Intimidation': 'cha', 'Investigation': 'int', 'Medicine': 'wis',
    'Nature': 'int', 'Perception': 'wis', 'Performance': 'cha', 'Persuasion': 'cha', 'Religion': 'int',
    'Sleight of Hand': 'dex', 'Stealth': 'dex', 'Survival': 'wis',
}


def pb(level):
    return 2 + (level - 1) // 4


def mod(score):
    return (score - 10) // 2


# Full-caster slot rows (identical in the Bard, Cleric, Druid, Sorcerer and Wizard tables).
FULL_SLOTS = [
    [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 2, 1, 1],
]
# Paladin / Ranger rows (from their tables).
HALF_SLOTS = [
    [2], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1],
    [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2],
]
# Eldritch Knight / Arcane Trickster (index = class level - 1; levels 1-2 have none).
THIRD_SLOTS = [
    [], [], [2], [3], [3], [3], [4, 2], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 2],
    [4, 3, 3], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1],
]
THIRD_PREPARED = [0, 0, 3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13]

CLASSES = {
    'Barbarian': dict(
        source=WIKI + 'barbarian:main', hd=12, saves=['str', 'con'],
        skills=(2, ['Animal Handling', 'Athletics', 'Intimidation', 'Nature', 'Perception', 'Survival']),
        armor={'light', 'medium', 'shield'}, asi=[4, 8, 12, 16, 19], priority=['str', 'con', 'dex'],
        mastery=[2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        rages=[2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6],
    ),
    'Bard': dict(
        source=WIKI + 'bard:main', hd=8, saves=['dex', 'cha'], skills=(3, list(SKILLS)),
        armor={'light'}, asi=[4, 8, 12, 16, 19], priority=['cha', 'dex', 'con'], casting='cha',
        cantrips=[2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        prepared=[4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], slots=FULL_SLOTS,
    ),
    'Cleric': dict(
        source=WIKI + 'cleric:main', hd=8, saves=['wis', 'cha'],
        skills=(2, ['History', 'Insight', 'Medicine', 'Persuasion', 'Religion']),
        armor={'light', 'medium', 'shield'}, asi=[4, 8, 12, 16, 19], priority=['wis', 'con', 'str'], casting='wis',
        cantrips=[3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
        prepared=[4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], slots=FULL_SLOTS,
        channel=[0, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4],
    ),
    'Druid': dict(
        source=DDB + '2190878-druid', hd=8, saves=['int', 'wis'],
        skills=(2, ['Animal Handling', 'Arcana', 'Insight', 'Medicine', 'Nature', 'Perception', 'Religion', 'Survival']),
        armor={'light', 'shield'}, asi=[4, 8, 12, 16, 19], priority=['wis', 'con', 'dex'], casting='wis',
        cantrips=[2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        prepared=[4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], slots=FULL_SLOTS,
        wildshape=[0, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4],
    ),
    'Fighter': dict(
        source=DDB + '2190879-fighter', hd=10, saves=['str', 'con'],
        skills=(2, ['Acrobatics', 'Animal Handling', 'Athletics', 'History', 'Insight', 'Intimidation', 'Persuasion', 'Perception', 'Survival']),
        armor={'light', 'medium', 'heavy', 'shield'}, asi=[4, 6, 8, 12, 14, 16, 19], priority=['str', 'con', 'dex'],
        mastery=[3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6],
        second_wind=[2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
    ),
    'Monk': dict(
        source=WIKI + 'monk:main', hd=8, saves=['str', 'dex'],
        skills=(2, ['Acrobatics', 'Athletics', 'History', 'Insight', 'Religion', 'Stealth']),
        armor=set(), asi=[4, 8, 12, 16, 19], priority=['dex', 'wis', 'con'],
        movement=[0, 10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20, 25, 25, 25, 25, 30, 30, 30],
    ),
    'Paladin': dict(
        source=WIKI + 'paladin:main', hd=10, saves=['wis', 'cha'],
        skills=(2, ['Athletics', 'Insight', 'Intimidation', 'Medicine', 'Persuasion', 'Religion']),
        armor={'light', 'medium', 'heavy', 'shield'}, asi=[4, 8, 12, 16, 19], priority=['str', 'cha', 'con'], casting='cha',
        prepared=[2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15], slots=HALF_SLOTS,
        channel=[0, 0, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3], mastery=[2] * 20,
    ),
    'Ranger': dict(
        source=WIKI + 'ranger:main', hd=10, saves=['str', 'dex'],
        skills=(3, ['Animal Handling', 'Athletics', 'Insight', 'Investigation', 'Nature', 'Perception', 'Stealth', 'Survival']),
        armor={'light', 'medium', 'shield'}, asi=[4, 8, 12, 16, 19], priority=['dex', 'wis', 'con'], casting='wis',
        prepared=[2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15], slots=HALF_SLOTS,
        favored=[2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6], mastery=[2] * 20,
    ),
    'Rogue': dict(
        source=WIKI + 'rogue:main', hd=8, saves=['dex', 'int'],
        skills=(4, ['Acrobatics', 'Athletics', 'Deception', 'Insight', 'Intimidation', 'Investigation', 'Perception', 'Persuasion', 'Sleight of Hand', 'Stealth']),
        armor={'light'}, asi=[4, 8, 10, 12, 16, 19], priority=['dex', 'con', 'int'], mastery=[2] * 20,
    ),
    'Sorcerer': dict(
        source=DDB + '2190884-sorcerer', hd=6, saves=['con', 'cha'],
        skills=(2, ['Arcana', 'Deception', 'Insight', 'Intimidation', 'Persuasion', 'Religion']),
        armor=set(), asi=[4, 8, 12, 16, 19], priority=['cha', 'con', 'dex'], casting='cha',
        cantrips=[4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
        prepared=[2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], slots=FULL_SLOTS,
    ),
    'Warlock': dict(
        source=WIKI + 'warlock:main', hd=8, saves=['wis', 'cha'],
        skills=(2, ['Arcana', 'Deception', 'History', 'Intimidation', 'Investigation', 'Nature', 'Religion']),
        armor={'light'}, asi=[4, 8, 12, 16, 19], priority=['cha', 'con', 'dex'], casting='cha',
        cantrips=[2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        prepared=[2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
        pact=[(1, 1), (2, 1), (2, 2), (2, 2), (2, 3), (2, 3), (2, 4), (2, 4), (2, 5), (2, 5), (3, 5), (3, 5), (3, 5), (3, 5),
              (3, 5), (3, 5), (4, 5), (4, 5), (4, 5), (4, 5)],
    ),
    'Wizard': dict(
        source=WIKI + 'wizard:main', hd=6, saves=['int', 'wis'],
        skills=(2, ['Arcana', 'History', 'Insight', 'Investigation', 'Medicine', 'Nature', 'Religion']),
        armor=set(), asi=[4, 8, 12, 16, 19], priority=['int', 'con', 'dex'], casting='int',
        cantrips=[3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
        prepared=[4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25], slots=FULL_SLOTS,
    ),
}

# Subclass spells you always have — always-prepared spells and granted cantrips: {class level: [names]}.
SUBCLASSES = {
    'Barbarian': {
        'Path of the Berserker': dict(source=WIKI + 'barbarian:path-of-the-berserker'),
        'Path of the Wild Heart': dict(source=WIKI + 'barbarian:path-of-the-wild-heart'),
        'Path of the World Tree': dict(source=WIKI + 'barbarian:path-of-the-world-tree'),
        'Path of the Zealot': dict(source=WIKI + 'barbarian:path-of-the-zealot'),
    },
    'Bard': {
        'College of Dance': dict(source=WIKI + 'bard:college-of-dance', unarmored=('cha',)),
        'College of Glamour': dict(source=WIKI + 'bard:college-of-glamour', spells={3: ['Charm Person', 'Mirror Image'], 6: ['Command']}),
        'College of Lore': dict(source=WIKI + 'bard:college-of-lore', bonus_skills=3),
        'College of Valor': dict(source=WIKI + 'bard:college-of-valor', armor={'medium', 'shield'}),
    },
    'Cleric': {
        'Life Domain': dict(source=WIKI + 'cleric:life-domain', spells={3: ['Aid', 'Bless', 'Cure Wounds', 'Lesser Restoration'], 5: ['Mass Healing Word', 'Revivify'], 7: ['Aura of Life', 'Death Ward'], 9: ['Greater Restoration', 'Mass Cure Wounds']}),
        'Light Domain': dict(source=WIKI + 'cleric:light-domain', spells={3: ['Burning Hands', 'Faerie Fire', 'Scorching Ray', 'See Invisibility'], 5: ['Daylight', 'Fireball'], 7: ['Arcane Eye', 'Wall of Fire'], 9: ['Flame Strike', 'Scrying']}),
        'Trickery Domain': dict(source=WIKI + 'cleric:trickery-domain', spells={3: ['Charm Person', 'Disguise Self', 'Invisibility', 'Pass without Trace'], 5: ['Hypnotic Pattern', 'Nondetection'], 7: ['Confusion', 'Dimension Door'], 9: ['Dominate Person', 'Modify Memory']}),
        'War Domain': dict(source=WIKI + 'cleric:war-domain', spells={3: ['Guiding Bolt', 'Magic Weapon', 'Shield of Faith', 'Spiritual Weapon'], 5: ["Crusader's Mantle", 'Spirit Guardians'], 7: ['Fire Shield', 'Freedom of Movement'], 9: ['Hold Monster', 'Steel Wind Strike']}),
    },
    'Druid': {
        'Circle of the Land': dict(source=WIKI + 'druid:circle-of-the-land', land={
            'Arid': {3: ['Blur', 'Burning Hands', 'Fire Bolt'], 5: ['Fireball'], 7: ['Blight'], 9: ['Wall of Stone']},
            'Polar': {3: ['Fog Cloud', 'Hold Person', 'Ray of Frost'], 5: ['Sleet Storm'], 7: ['Ice Storm'], 9: ['Cone of Cold']},
            'Temperate': {3: ['Misty Step', 'Shocking Grasp', 'Sleep'], 5: ['Lightning Bolt'], 7: ['Freedom of Movement'], 9: ['Tree Stride']},
            'Tropical': {3: ['Acid Splash', 'Ray of Sickness', 'Web'], 5: ['Stinking Cloud'], 7: ['Polymorph'], 9: ['Insect Plague']},
        }),
        'Circle of the Moon': dict(source=WIKI + 'druid:circle-of-the-moon', spells={3: ['Cure Wounds', 'Moonbeam', 'Starry Wisp'], 5: ['Conjure Animals'], 7: ['Fount of Moonlight'], 9: ['Mass Cure Wounds']}),
        # The wiki page omits Shatter; the PHB text (World Anvil, Wargamer) lists it at level 3.
        'Circle of the Sea': dict(source='https://www.worldanvil.com/block/1484375', spells={3: ['Fog Cloud', 'Gust of Wind', 'Ray of Frost', 'Shatter', 'Thunderwave'], 5: ['Lightning Bolt', 'Water Breathing'], 7: ['Control Water', 'Ice Storm'], 9: ['Conjure Elemental', 'Hold Monster']}),
        'Circle of the Stars': dict(source=WIKI + 'druid:circle-of-the-stars', spells={3: ['Guidance', 'Guiding Bolt']}),
    },
    'Fighter': {
        'Battle Master': dict(source=WIKI + 'fighter:battle-master', student_of_war=True),
        'Champion': dict(source=DDB + '2190879-fighter', extra_style=7),
        'Eldritch Knight': dict(source=WIKI + 'fighter:eldritch-knight', third_caster=True, third_cantrips=(2, 3)),
        'Psi Warrior': dict(source=WIKI + 'fighter:psi-warrior'),
    },
    'Monk': {
        'Warrior of Mercy': dict(source=WIKI + 'monk:warrior-of-mercy', fixed_skills=['Insight', 'Medicine']),
        'Warrior of Shadow': dict(source=WIKI + 'monk:warrior-of-shadow', spells={3: ['Minor Illusion']}),
        'Warrior of the Elements': dict(source=WIKI + 'monk:warrior-of-the-elements', spells={3: ['Elementalism']}),
        'Warrior of the Open Hand': dict(source=WIKI + 'monk:warrior-of-the-open-hand'),
    },
    'Paladin': {
        'Oath of Devotion': dict(source=WIKI + 'paladin:oath-of-devotion', spells={3: ['Protection from Evil and Good', 'Shield of Faith'], 5: ['Aid', 'Zone of Truth'], 9: ['Beacon of Hope', 'Dispel Magic'], 13: ['Freedom of Movement', 'Guardian of Faith'], 17: ['Commune', 'Flame Strike']}),
        'Oath of Glory': dict(source=WIKI + 'paladin:oath-of-glory', spells={3: ['Guiding Bolt', 'Heroism'], 5: ['Enhance Ability', 'Magic Weapon'], 9: ['Haste', 'Protection from Energy'], 13: ['Compulsion', 'Freedom of Movement'], 17: ['Legend Lore', "Yolande's Regal Presence"]}, speed_at=(7, 10)),
        'Oath of the Ancients': dict(source=WIKI + 'paladin:oath-of-the-ancients', spells={3: ['Ensnaring Strike', 'Speak with Animals'], 5: ['Misty Step', 'Moonbeam'], 9: ['Plant Growth', 'Protection from Energy'], 13: ['Ice Storm', 'Stoneskin'], 17: ['Commune with Nature', 'Tree Stride']}),
        'Oath of Vengeance': dict(source=WIKI + 'paladin:oath-of-vengeance', spells={3: ['Bane', "Hunter's Mark"], 5: ['Hold Person', 'Misty Step'], 9: ['Haste', 'Protection from Energy'], 13: ['Banishment', 'Dimension Door'], 17: ['Hold Monster', 'Scrying']}),
    },
    'Ranger': {
        'Beast Master': dict(source=WIKI + 'ranger:beast-master'),
        'Fey Wanderer': dict(source=WIKI + 'ranger:fey-wanderer', spells={3: ['Charm Person'], 5: ['Misty Step'], 9: ['Summon Fey'], 13: ['Dimension Door'], 17: ['Mislead']}, fey_skill=True),
        'Gloom Stalker': dict(source=WIKI + 'ranger:gloom-stalker', spells={3: ['Disguise Self'], 5: ['Rope Trick'], 9: ['Fear'], 13: ['Greater Invisibility'], 17: ['Seeming']}, gloom=True),
        'Hunter': dict(source=WIKI + 'ranger:hunter'),
    },
    'Rogue': {
        'Arcane Trickster': dict(source=WIKI + 'rogue:arcane-trickster', third_caster=True, third_cantrips=(3, 4), spells={3: ['Mage Hand']}),
        'Assassin': dict(source=WIKI + 'rogue:assassin'),
        'Soulknife': dict(source=WIKI + 'rogue:soulknife'),
        'Thief': dict(source=WIKI + 'rogue:thief'),
    },
    'Sorcerer': {
        'Aberrant Sorcery': dict(source=WIKI + 'sorcerer:aberrant-sorcery', spells={3: ['Arms of Hadar', 'Calm Emotions', 'Detect Thoughts', 'Dissonant Whispers', 'Mind Sliver'], 5: ['Hunger of Hadar', 'Sending'], 7: ["Evard's Black Tentacles", 'Summon Aberration'], 9: ["Rary's Telepathic Bond", 'Telekinesis']}),
        'Clockwork Sorcery': dict(source=WIKI + 'sorcerer:clockwork-sorcery', spells={3: ['Aid', 'Alarm', 'Lesser Restoration', 'Protection from Evil and Good'], 5: ['Dispel Magic', 'Protection from Energy'], 7: ['Freedom of Movement', 'Summon Construct'], 9: ['Greater Restoration', 'Wall of Force']}),
        'Draconic Sorcery': dict(source=WIKI + 'sorcerer:draconic-sorcery', spells={3: ['Alter Self', 'Chromatic Orb', 'Command', "Dragon's Breath"], 5: ['Fear', 'Fly'], 7: ['Arcane Eye', 'Charm Monster'], 9: ['Legend Lore', 'Summon Dragon']}, draconic=True),
        'Wild Magic Sorcery': dict(source=WIKI + 'sorcerer:wild-magic-sorcery'),
    },
    'Warlock': {
        'Archfey Patron': dict(source=WIKI + 'warlock:archfey-patron', spells={3: ['Calm Emotions', 'Faerie Fire', 'Misty Step', 'Phantasmal Force', 'Sleep'], 5: ['Blink', 'Plant Growth'], 7: ['Dominate Beast', 'Greater Invisibility'], 9: ['Dominate Person', 'Seeming']}),
        'Celestial Patron': dict(source=WIKI + 'warlock:celestial-patron', spells={3: ['Aid', 'Cure Wounds', 'Guiding Bolt', 'Lesser Restoration', 'Light', 'Sacred Flame'], 5: ['Daylight', 'Revivify'], 7: ['Guardian of Faith', 'Wall of Fire'], 9: ['Greater Restoration', 'Summon Celestial']}),
        'Fiend Patron': dict(source=WIKI + 'warlock:fiend-patron', spells={3: ['Burning Hands', 'Command', 'Scorching Ray', 'Suggestion'], 5: ['Fireball', 'Stinking Cloud'], 7: ['Fire Shield', 'Wall of Fire'], 9: ['Geas', 'Insect Plague']}),
        'Great Old One Patron': dict(source=WIKI + 'warlock:great-old-one-patron', spells={3: ['Detect Thoughts', 'Dissonant Whispers', 'Phantasmal Force', "Tasha's Hideous Laughter"], 5: ['Clairvoyance', 'Hunger of Hadar'], 7: ['Confusion', 'Summon Aberration'], 9: ['Modify Memory', 'Telekinesis'], 10: ['Hex']}),
    },
    'Wizard': {
        'Abjurer': dict(source=WIKI + 'wizard:abjurer', spells={10: ['Counterspell', 'Dispel Magic']}),
        'Diviner': dict(source=WIKI + 'wizard:diviner'),
        'Evoker': dict(source=WIKI + 'wizard:evoker'),
        'Illusionist': dict(source=WIKI + 'wizard:illusionist', spells={3: ['Minor Illusion'], 6: ['Summon Beast', 'Summon Fey']}),
    },
}

SPECIES = {
    'Dwarf': dict(source=WIKI + 'species:dwarf', speed=30, darkvision=120, hp_per_level=1),
    'Elf': dict(source=WIKI + 'species:elf', speed=30, darkvision=60, keen_senses=['Insight', 'Perception', 'Survival'],
                lineages={'Drow': dict(darkvision=120), 'High Elf': {}, 'Wood Elf': dict(speed=35)}),
    'Goliath': dict(source=WIKI + 'species:goliath', speed=35, darkvision=0),
    'Human': dict(source=WIKI + 'species:human', speed=30, darkvision=0, skillful=True, versatile=['Alert', 'Tough', 'Skilled']),
    'Orc': dict(source=WIKI + 'species:orc', speed=30, darkvision=120),
    'Halfling': dict(source=WIKI + 'species:halfling', speed=30, darkvision=0),
}

BACKGROUNDS = {
    'Soldier': dict(source=WIKI + 'background:soldier', abilities=['str', 'dex', 'con'], feat='Savage Attacker', skills=['Athletics', 'Intimidation']),
    'Sage': dict(source=WIKI + 'background:sage', abilities=['con', 'int', 'wis'], feat='Magic Initiate (Wizard)', skills=['Arcana', 'History']),
    'Acolyte': dict(source=WIKI + 'background:acolyte', abilities=['int', 'wis', 'cha'], feat='Magic Initiate (Cleric)', skills=['Insight', 'Religion']),
    'Criminal': dict(source=WIKI + 'background:criminal', abilities=['dex', 'con', 'int'], feat='Alert', skills=['Sleight of Hand', 'Stealth']),
    'Farmer': dict(source=WIKI + 'background:farmer', abilities=['str', 'con', 'wis'], feat='Tough', skills=['Animal Handling', 'Nature']),
    'Noble': dict(source=WIKI + 'background:noble', abilities=['str', 'int', 'cha'], feat='Skilled', skills=['History', 'Persuasion']),
    'Wayfarer': dict(source=WIKI + 'background:wayfarer', abilities=['dex', 'wis', 'cha'], feat='Lucky', skills=['Insight', 'Stealth']),
}

FEAT_SOURCES = {
    'Alert': WIKI + 'feat:alert', 'Tough': WIKI + 'feat:tough', 'Lucky': WIKI + 'feat:lucky',
    'Skilled': WIKI + 'feat:skilled', 'Ability Score Improvement': WIKI + 'feat:ability-score-improvement',
}

# Armor: (category, base AC, dex cap or None, strength requirement or None). Same values on roll20,
# aidedd and the SRD 5.2 armor table.
ARMOR = {
    'Padded Armor': ('light', 11, None, None), 'Leather Armor': ('light', 11, None, None),
    'Studded Leather Armor': ('light', 12, None, None),
    'Hide Armor': ('medium', 12, 2, None), 'Chain Shirt': ('medium', 13, 2, None), 'Scale Mail': ('medium', 14, 2, None),
    'Breastplate': ('medium', 14, 2, None), 'Half Plate Armor': ('medium', 15, 2, None),
    'Ring Mail': ('heavy', 14, 0, None), 'Chain Mail': ('heavy', 16, 0, 13), 'Splint Armor': ('heavy', 17, 0, 15),
    'Plate Armor': ('heavy', 18, 0, 15),
}
ARMOR_SOURCE = 'https://roll20.net/compendium/dnd5e/Rules:Armor?expansion=33335'

# Magic items that require attunement, with their effects (all from the wiki item pages).
MAGIC_ITEMS = {
    'Ring of Protection': dict(source=WIKI + 'magic-item:ring-of-protection', ac=1, saves=1),
    'Cloak of Protection': dict(source=WIKI + 'magic-item:cloak-of-protection', ac=1, saves=1),
    'Amulet of Health': dict(source=WIKI + 'magic-item:amulet-of-health', set_score=('con', 19)),
    'Belt of Hill Giant Strength': dict(source=WIKI + 'magic-item:belt-of-giant-strength', set_score=('str', 21)),
    'Bracers of Defense': dict(source=WIKI + 'magic-item:bracers-of-defense', ac_unarmored=2),
    'Staff of Power': dict(source=WIKI + 'magic-item:staff-of-power', ac=2, saves=2, spell_attack=2, casters_only=True),
    'Robe of the Archmagi': dict(source=WIKI + 'magic-item:robe-of-the-archmagi', robe_ac=15, spell_attack=2, spell_dc=2, casters_only=True),
    'Ioun Stone of Agility': dict(source=WIKI + 'magic-item:ioun-stone', add_score=('dex', 2)),
    'Ioun Stone of Fortitude': dict(source=WIKI + 'magic-item:ioun-stone', add_score=('con', 2)),
    'Ioun Stone of Protection': dict(source=WIKI + 'magic-item:ioun-stone', ac=1),
}
ATTUNEMENT_LIMIT = 3

# "+N to a maximum of 20" items (Ioun stones) count toward your score; "your score is X" items
# (Amulet of Health, belts) then apply only if X is higher. Community reading of the rules:
SET_SCORE_ORDER_SOURCE = 'https://www.dndbeyond.com/forums/rules-game-mechanics/49966-double-advantage-is-there-any-rule-against-it/next'
