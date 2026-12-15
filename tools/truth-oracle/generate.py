"""
Truth oracle: builds one random 2024 character per Player's Handbook subclass (random level 3-20,
species, background, ability scores, gear and attuned magic items) and computes its expected
character sheet from rules2024.py — web-sourced rules, independent of the app's code and data.

    python3 generate.py > ../../src/test/truth/characters.json

Same seed → same characters. Each character lists the web pages its rules came from.
"""
import json
import random
import sys

from rules2024 import (ABILITIES, ARMOR, ARMOR_SOURCE, SET_SCORE_ORDER_SOURCE, ATTUNEMENT_LIMIT, BACKGROUNDS, CLASSES, FEAT_SOURCES,
                       MAGIC_ITEMS, SKILLS, SPECIES, SUBCLASSES, THIRD_PREPARED, THIRD_SLOTS, mod, pb)

SEED = 20241215
STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]
STYLE_FEATS = ['Defense', 'Archery', 'Dueling']
CASTER_CLASSES = {'Sorcerer', 'Warlock', 'Wizard'}

# Names the app's item data uses (identifiers only — no rules come from the app).
APP_ITEM = {
    'Ring of Protection': ('Ring of Protection', 'XDMG'), 'Cloak of Protection': ('Cloak of Protection', 'XDMG'),
    'Amulet of Health': ('Amulet of Health', 'XDMG'), 'Belt of Hill Giant Strength': ('Belt of Hill Giant Strength', 'XDMG'),
    'Bracers of Defense': ('Bracers of Defense', 'XDMG'), 'Staff of Power': ('Staff of Power', 'XDMG'),
    'Robe of the Archmagi': ('Robe of the Archmagi', 'XDMG'), 'Ioun Stone of Agility': ('Ioun Stone, Agility', 'XDMG'),
    'Ioun Stone of Fortitude': ('Ioun Stone, Fortitude', 'XDMG'), 'Ioun Stone of Protection': ('Ioun Stone, Protection', 'XDMG'),
    'Shield': ('Shield', 'XPHB'), 'Quarterstaff': ('Quarterstaff', 'XPHB'), 'Dagger': ('Dagger', 'XPHB'),
}
for armor in ARMOR:
    APP_ITEM[armor] = (armor, 'XPHB')


def at_least_one(n):
    return max(1, n)


class Character:
    def __init__(self, rng, cls, sub, idx):
        self.rng, self.cls, self.sub = rng, cls, sub
        self.c = CLASSES[cls]
        self.s = SUBCLASSES[cls][sub]
        self.id = f"{cls.lower()}-{sub.lower().replace(' ', '-').replace('of-the-', '').replace('path-', '').replace('college-', '').replace('circle-', '').replace('oath-', '').replace('warrior-', '')}"
        self.level = rng.randint(3, 20)
        self.prof = {}        # skill -> 'proficient' | 'expertise'
        self.level_ups = []   # decisions in the order a player makes them
        self.sources = {self.c['source'], self.s['source']}
        self.feats = []
        self._build()

    # ── choices ────────────────────────────────────────────────────────────────
    def _pick_skills(self, pool, n):
        fresh = [s for s in pool if s not in self.prof]
        self.rng.shuffle(fresh)
        picks = fresh[:n]
        if len(picks) < n:  # pool exhausted: take already-known ones (no effect, but the choice is made)
            picks += [s for s in pool if s not in picks][:n - len(picks)]
        for p in picks:
            self.prof.setdefault(p, 'proficient')
        return picks

    def _pick_expertise(self, n, pool=None):
        candidates = [s for s, lvl in self.prof.items() if lvl == 'proficient' and (pool is None or s in pool)]
        self.rng.shuffle(candidates)
        picks = sorted(candidates[:n])
        for p in picks:
            self.prof[p] = 'expertise'
        return picks

    def _asi(self, scores, cap=20):
        order = [a for a in self.c['priority'] if scores[a] < cap] + [a for a in ABILITIES if a not in self.c['priority'] and scores[a] < cap]
        plus = {}
        if self.rng.random() < 0.3 and len(order) >= 2:
            for a in order[:2]:
                plus[a] = 1
        else:
            points = 2
            for a in order:
                while points and scores[a] + plus.get(a, 0) < cap:
                    plus[a] = plus.get(a, 0) + 1
                    points -= 1
        for a, v in plus.items():
            scores[a] += v
        return plus

    def _build(self):
        rng, c, s, L = self.rng, self.c, self.s, self.level
        # Ability scores: standard array, class priorities first.
        rest = [a for a in ABILITIES if a not in c['priority']]
        rng.shuffle(rest)
        order = c['priority'] + rest
        self.base = dict(zip(order, STANDARD_ARRAY))
        scores = dict(self.base)

        # Background (+2/+1 or +1/+1/+1 among its three abilities).
        self.bg_name = rng.choice(list(BACKGROUNDS))
        bg = BACKGROUNDS[self.bg_name]
        self.sources.add(bg['source'])
        ranked = sorted(bg['abilities'], key=lambda a: (c['priority'].index(a) if a in c['priority'] else 9, a))
        if rng.random() < 0.3:
            self.bg_choice = {'plus1': sorted(bg['abilities'])}
            for a in bg['abilities']:
                scores[a] += 1
        else:
            self.bg_choice = {'plus2': ranked[0], 'plus1': ranked[1]}
            scores[ranked[0]] += 2
            scores[ranked[1]] += 1
        for sk in bg['skills']:
            self.prof[sk] = 'proficient'
        self.feats.append(bg['feat'])

        # Species.
        self.species = rng.choice(list(SPECIES))
        sp = SPECIES[self.species]
        self.sources.add(sp['source'])
        self.species_choice = {'name': self.species}
        if 'lineages' in sp:
            self.species_choice['lineage'] = rng.choice(list(sp['lineages']))
        if sp.get('keen_senses'):
            self.species_choice['skill'] = self._pick_skills(sp['keen_senses'], 1)[0]
        if sp.get('skillful'):
            self.species_choice['skill'] = self._pick_skills(list(SKILLS), 1)[0]
        if sp.get('versatile'):
            feat = rng.choice([f for f in sp['versatile'] if f not in self.feats])
            self.species_choice['originFeat'] = feat
            self.feats.append(feat)
        # Skilled (Noble's origin feat, or a Human's): three skills.
        self.skilled = {}
        for owner, feat in [('background', bg['feat']), ('species', self.species_choice.get('originFeat'))]:
            if feat == 'Skilled':
                self.skilled[owner] = self._pick_skills(list(SKILLS), 3)
        for f in self.feats:
            if f in FEAT_SOURCES:
                self.sources.add(FEAT_SOURCES[f])

        # Class skills.
        n, pool = c['skills']
        if self.cls == 'Wizard':  # Scholar needs one of its skills: make sure a wizard has one
            scholar = ['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Religion']
            if not any(k in self.prof for k in scholar):
                first = self._pick_skills([k for k in pool if k in scholar], 1)
                self.class_skills = first + self._pick_skills(pool, n - 1)
            else:
                self.class_skills = self._pick_skills(pool, n)
        else:
            self.class_skills = self._pick_skills(pool, n)

        # Level by level.
        self.style = []
        self.order = None
        self.land = None
        for lvl in range(1, L + 1):
            if lvl == 1 and self.cls == 'Rogue':
                self.level_ups.append(dict(level=1, kind='expertise', feature='Expertise', skills=self._pick_expertise(2)))
            if lvl == 1 and self.cls == 'Fighter' or lvl == 2 and self.cls in ('Paladin', 'Ranger'):
                style = rng.choice(STYLE_FEATS)
                self.style.append(style)
                self.level_ups.append(dict(level=lvl, kind='fightingStyle', name=style))
            if lvl == 1 and self.cls == 'Cleric':
                self.order = rng.choice(['Protector', 'Thaumaturge'])
                self.level_ups.append(dict(level=1, kind='divineOrder', name=self.order))
            if lvl == 1 and self.cls == 'Druid':
                self.order = rng.choice(['Magician', 'Warden'])
                self.level_ups.append(dict(level=1, kind='primalOrder', name=self.order))
            if lvl == 2 and self.cls == 'Bard':
                self.level_ups.append(dict(level=2, kind='expertise', feature='Expertise', skills=self._pick_expertise(2)))
            if lvl == 2 and self.cls == 'Ranger':
                self.level_ups.append(dict(level=2, kind='expertise', feature='Deft Explorer', skills=self._pick_expertise(1)))
            if lvl == 2 and self.cls == 'Wizard':
                self.level_ups.append(dict(level=2, kind='expertise', feature='Scholar',
                                           skills=self._pick_expertise(1, ['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Religion'])))
            if lvl == 3:
                self.level_ups.append(dict(level=3, kind='subclass', name=self.sub))
                if self.cls == 'Barbarian':
                    self.level_ups.append(dict(level=3, kind='skills', feature='Primal Knowledge', skills=self._pick_skills(c['skills'][1], 1)))
                if s.get('bonus_skills'):
                    self.level_ups.append(dict(level=3, kind='skills', feature='Bonus Proficiencies', skills=self._pick_skills(list(SKILLS), 3)))
                if s.get('fey_skill'):
                    self.level_ups.append(dict(level=3, kind='skills', feature='Otherworldly Glamour', skills=self._pick_skills(['Deception', 'Performance', 'Persuasion'], 1)))
                if s.get('student_of_war'):
                    self.level_ups.append(dict(level=3, kind='skills', feature='Student of War', skills=self._pick_skills(CLASSES['Fighter']['skills'][1], 1)))
                for sk in s.get('fixed_skills', []):
                    self.prof.setdefault(sk, 'proficient')
                if 'land' in s:
                    self.land = rng.choice(list(s['land']))
                    self.level_ups.append(dict(level=3, kind='land', name=self.land))
            if lvl == 6 and self.cls == 'Rogue':
                self.level_ups.append(dict(level=6, kind='expertise', feature='Expertise', skills=self._pick_expertise(2)))
            if lvl == 7 and s.get('extra_style') == 7:
                style = rng.choice([x for x in STYLE_FEATS if x not in self.style])
                self.style.append(style)
                self.level_ups.append(dict(level=7, kind='fightingStyle', name=style))
            if lvl == 9 and self.cls == 'Bard':
                self.level_ups.append(dict(level=9, kind='expertise', feature='Expertise', skills=self._pick_expertise(2)))
            if lvl == 9 and self.cls == 'Ranger':
                self.level_ups.append(dict(level=9, kind='expertise', feature='Expertise', skills=self._pick_expertise(2)))
            if lvl in c['asi']:
                self.level_ups.append(dict(level=lvl, kind='asi', abilities=self._asi(scores)))
        # Level 20 capstones raise scores past 20 (to 25).
        if L == 20 and self.cls == 'Barbarian':
            for a in ('str', 'con'):
                scores[a] = min(25, scores[a] + 4)
        if L == 20 and self.cls == 'Monk':
            for a in ('dex', 'wis'):
                scores[a] = min(25, scores[a] + 4)
        self.scores_before_items = scores
        self._gear()

    def _armor_training(self):
        t = set(self.c['armor']) | set(self.s.get('armor', set()))
        if self.order == 'Protector':
            t.add('heavy')
        if self.order == 'Warden':
            t.add('medium')
        return t

    def _gear(self):
        rng = self.rng
        training = self._armor_training()
        unarmored_feature = self.cls in ('Barbarian', 'Monk') or self.s.get('unarmored') or self.s.get('draconic')
        self.armor, self.shield = None, False
        choices = [a for a, (cat, *_rest) in ARMOR.items() if cat in training]
        if choices and not (unarmored_feature and rng.random() < 0.6):
            self.armor = rng.choice(choices)
        if 'shield' in training and rng.random() < 0.4:
            self.shield = True
        pool = [i for i, d in MAGIC_ITEMS.items() if not d.get('casters_only') or self.cls in CASTER_CLASSES]
        n = rng.choices([0, 1, 2, 3, 4], weights=[2, 3, 3, 3, 3])[0]
        self.magic = rng.sample(pool, n)
        self.sources.add(ARMOR_SOURCE)
        for m in self.magic:
            self.sources.add(MAGIC_ITEMS[m]['source'])
            if 'set_score' in MAGIC_ITEMS[m] or 'add_score' in MAGIC_ITEMS[m]:
                self.sources.add(SET_SCORE_ORDER_SOURCE)

    # ── expected sheet ─────────────────────────────────────────────────────────
    def expected(self):
        c, s, L = self.c, self.s, self.level
        P = pb(L)
        attuned = self.magic[:ATTUNEMENT_LIMIT]
        fx = [MAGIC_ITEMS[m] for m in attuned]

        scores = dict(self.scores_before_items)
        # Increases first (Ioun stones), then "your score is X" items if higher.
        for f in fx:
            if 'add_score' in f:
                a, v = f['add_score']
                if scores[a] < 20:
                    scores[a] = min(20, scores[a] + v)
        for f in fx:
            if 'set_score' in f:
                a, v = f['set_score']
                scores[a] = max(scores[a], v)
        m = {a: mod(v) for a, v in scores.items()}

        # Saving throws.
        save_prof = set(c['saves'])
        if s.get('gloom') and L >= 7:
            save_prof.add('wis' if 'wis' not in save_prof else 'int')
        if self.cls == 'Monk' and L >= 14:
            save_prof |= set(ABILITIES)
        if self.cls == 'Rogue' and L >= 15:
            save_prof |= {'wis', 'cha'}
        save_bonus = sum(f.get('saves', 0) for f in fx)
        if self.cls == 'Paladin' and L >= 6:
            save_bonus += at_least_one(m['cha'])
        saves = {a: m[a] + (P if a in save_prof else 0) + save_bonus for a in ABILITIES}

        # Skills.
        skills = {}
        for sk, ab in SKILLS.items():
            lvl = self.prof.get(sk)
            v = m[ab] + (2 * P if lvl == 'expertise' else P if lvl == 'proficient' else 0)
            if not lvl and self.cls == 'Bard':  # Jack of All Trades (level 2)
                v += P // 2
            if self.order == 'Thaumaturge' and sk in ('Arcana', 'Religion'):
                v += at_least_one(m['wis'])
            if self.order == 'Magician' and sk in ('Arcana', 'Nature'):
                v += at_least_one(m['wis'])
            if s.get('fey_skill') and ab == 'cha':
                v += at_least_one(m['wis'])
            skills[sk] = v

        initiative = m['dex'] + (P if 'Alert' in self.feats else 0) + (m['wis'] if s.get('gloom') else 0)

        # Armor Class: best applicable base, then bonuses.
        armor = ARMOR.get(self.armor) if self.armor else None
        bases = []
        if armor:
            cat, base, cap, _ = armor
            bases.append(base + (m['dex'] if cap is None else min(m['dex'], cap)))
        else:
            bases.append(10 + m['dex'])
            if self.cls == 'Barbarian':
                bases.append(10 + m['dex'] + m['con'])
            if self.cls == 'Monk' and not self.shield:
                bases.append(10 + m['dex'] + m['wis'])
            if s.get('unarmored') and not self.shield:
                bases.append(10 + m['dex'] + m['cha'])
            if s.get('draconic'):
                bases.append(10 + m['dex'] + m['cha'])
            for f in fx:
                if 'robe_ac' in f:
                    bases.append(f['robe_ac'] + m['dex'])
        ac = max(bases) + (2 if self.shield else 0) + sum(f.get('ac', 0) for f in fx)
        if armor and 'Defense' in self.style:
            ac += 1
        if not armor and not self.shield:
            ac += sum(f.get('ac_unarmored', 0) for f in fx)

        # Hit points: max die at level 1, then the fixed average (die/2 + 1).
        hd = c['hd']
        hp = hd + m['con'] + (hd // 2 + 1 + m['con']) * (L - 1)
        if self.species == 'Dwarf':
            hp += L
        if 'Tough' in self.feats:
            hp += 2 * L
        if s.get('draconic'):
            hp += L  # 3 at level 3, then +1 per sorcerer level

        # Speed.
        sp = SPECIES[self.species]
        speed = sp['lineages'][self.species_choice['lineage']].get('speed', sp['speed']) if 'lineages' in sp else sp['speed']
        heavy = armor and armor[0] == 'heavy'
        if self.cls == 'Barbarian' and L >= 5 and not heavy:
            speed += 10
        if self.cls == 'Monk' and not armor and not self.shield:
            speed += c['movement'][L - 1]
        if self.cls == 'Ranger' and L >= 6 and not heavy:
            speed += 10
        if s.get('speed_at') and L >= s['speed_at'][0]:
            speed += s['speed_at'][1]
        if armor and armor[3] and scores['str'] < armor[3]:
            speed -= 10

        darkvision = sp.get('darkvision', 0)
        if 'lineages' in sp:
            darkvision = sp['lineages'][self.species_choice['lineage']].get('darkvision', darkvision)
        if s.get('gloom'):
            darkvision = darkvision + 60 if darkvision else 60

        # Spellcasting.
        casting = None
        dc_bonus = sum(f.get('spell_dc', 0) for f in fx)
        atk_bonus = sum(f.get('spell_attack', 0) for f in fx)
        if 'casting' in c:
            ab = c['casting']
            casting = dict(ability=ab, dc=8 + P + m[ab] + dc_bonus, attack=P + m[ab] + atk_bonus,
                           prepared=c['prepared'][L - 1], cantrips=c.get('cantrips', [0] * 20)[L - 1])
            if 'pact' in c:
                casting['pact'] = dict(slots=c['pact'][L - 1][0], level=c['pact'][L - 1][1])
                casting['slots'] = [0] * 9
            else:
                row = c['slots'][L - 1]
                casting['slots'] = row + [0] * (9 - len(row))
        elif s.get('third_caster'):
            lo, hi = s['third_cantrips']
            casting = dict(ability='int', dc=8 + P + m['int'] + dc_bonus, attack=P + m['int'] + atk_bonus,
                           prepared=THIRD_PREPARED[L - 1], cantrips=hi if L >= 10 else lo)
            row = THIRD_SLOTS[L - 1]
            casting['slots'] = row + [0] * (9 - len(row))

        spells = []
        table = s.get('land', {}).get(self.land) if self.land else s.get('spells', {})
        for at, names in (table or {}).items():
            if L >= at:
                spells += names

        return dict(
            level=L, proficiencyBonus=P, abilities=scores, saves=saves, skills=skills,
            initiative=initiative, passivePerception=10 + skills['Perception'], ac=ac, hpMax=hp,
            speed=speed, darkvision=darkvision, weaponMastery=c.get('mastery', [0] * 20)[L - 1],
            spellcasting=casting, alwaysPrepared=sorted(spells), resources=self._resources(m, P),
            attuned=attuned,
        )

    def _resources(self, m, P):
        c, s, L, cls, sub = self.c, self.s, self.level, self.cls, self.sub
        r = {}
        if cls == 'Barbarian':
            r['rage'] = c['rages'][L - 1]
        if cls == 'Bard':
            r['bardicInspiration'] = at_least_one(m['cha'])
        if c.get('channel') and c['channel'][L - 1]:
            r['channelDivinity'] = c['channel'][L - 1]
        if c.get('wildshape') and c['wildshape'][L - 1]:
            r['wildShape'] = c['wildshape'][L - 1]
        if cls == 'Fighter':
            r['secondWind'] = c['second_wind'][L - 1]
            r['actionSurge'] = 2 if L >= 17 else 1
            if L >= 9:
                r['indomitable'] = 3 if L >= 17 else 2 if L >= 13 else 1
        if cls == 'Monk':
            r['focusPoints'] = L
        if cls == 'Paladin':
            r['layOnHands'] = 5 * L
        if cls == 'Ranger':
            r['favoredEnemy'] = c['favored'][L - 1]
        if cls == 'Sorcerer':
            r['sorceryPoints'] = L
            r['innateSorcery'] = 2
        if sub == 'Battle Master':
            r['superiorityDice'] = 6 if L >= 15 else 5 if L >= 7 else 4
        if sub in ('Psi Warrior', 'Soulknife'):
            r['psionicEnergy'] = 12 if L >= 17 else 10 if L >= 13 else 8 if L >= 9 else 6 if L >= 5 else 4
        if sub == 'Path of the Zealot':
            r['warriorOfTheGods'] = 7 if L >= 17 else 6 if L >= 12 else 5 if L >= 6 else 4
        if sub == 'Light Domain':
            r['wardingFlare'] = at_least_one(m['wis'])
        if sub == 'War Domain':
            r['warPriest'] = at_least_one(m['wis'])
        if sub == 'Warrior of the Open Hand' and L >= 6:
            r['wholenessOfBody'] = at_least_one(m['wis'])
        if sub == 'Archfey Patron':
            r['stepsOfTheFey'] = at_least_one(m['cha'])
        if sub == 'Celestial Patron':
            r['healingLight'] = 1 + L
        if sub == 'Fiend Patron' and L >= 6:
            r['darkOnesOwnLuck'] = at_least_one(m['cha'])
        if sub == 'Clockwork Sorcery':
            r['restoreBalance'] = at_least_one(m['cha'])
        if sub == 'Diviner':
            r['portent'] = 3 if L >= 14 else 2
        if sub == 'Gloom Stalker':
            r['dreadfulStrike'] = at_least_one(m['wis'])
        if sub == 'Oath of Glory' and L >= 15:
            r['gloriousDefense'] = at_least_one(m['cha'])
        if sub == 'Circle of the Moon' and L >= 10:
            r['moonlightStep'] = at_least_one(m['wis'])
        if sub == 'Circle of the Stars':
            r['starMap'] = at_least_one(m['wis'])
            if L >= 6:
                r['cosmicOmen'] = at_least_one(m['wis'])
        if sub == 'Warrior of Mercy' and L >= 11:
            r['flurryOfHealingAndHarm'] = at_least_one(m['wis'])
        if 'Lucky' in self.feats:
            r['luck'] = P
        if self.species == 'Orc':
            r['adrenalineRush'] = P
            r['relentlessEndurance'] = 1
        if self.species == 'Dwarf':
            r['stonecunning'] = P
        if self.species == 'Goliath':
            r['giantAncestry'] = P
        return r

    def to_json(self):
        gear = []
        if self.armor:
            gear.append(dict(name=self.armor, equipped=True))
        if self.shield:
            gear.append(dict(name='Shield', equipped=True))
        gear.append(dict(name='Quarterstaff' if self.cls in CASTER_CLASSES else 'Dagger', equipped=True))
        for i, item in enumerate(self.magic):
            gear.append(dict(name=item, equipped=True, attune=True, overLimit=i >= ATTUNEMENT_LIMIT))
        for g in gear:
            n, src = APP_ITEM[g['name']]
            g['ref'] = dict(name=n, source=src)
        return dict(
            id=self.id, class_=self.cls, subclass=self.sub, level=self.level,
            species=self.species_choice, background=dict(name=self.bg_name, **self.bg_choice),
            skilled=self.skilled, baseScores=self.base, classSkills=self.class_skills, levelUps=self.level_ups,
            equipment=gear, expected=self.expected(), sources=sorted(self.sources),
        )


def main():
    rng = random.Random(SEED)
    out = []
    for cls, subs in SUBCLASSES.items():
        for i, sub in enumerate(subs):
            out.append(Character(rng, cls, sub, i).to_json())
    json.dump({'seed': SEED, 'generatedBy': 'tools/truth-oracle/generate.py', 'characters': out}, sys.stdout, indent=1)


if __name__ == '__main__':
    main()
