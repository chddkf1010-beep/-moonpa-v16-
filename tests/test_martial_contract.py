import unittest

from campaign import Campaign, unit
from combat import SKILLS, skill_profile, skill_qi_cost
import moonpa_prebattle as prebattle
from moonpa_savegame import create_save, load_save


class MartialContractTest(unittest.TestCase):
    def test_profile_matches_existing_qi_and_advanced_pin_resolution(self):
        self.assertIn('제어', skill_profile('pin')['tags'])
        self.assertNotIn('제어', skill_profile('advanced_2_1')['tags'])
        for key in SKILLS:
            actual = skill_profile(key, 2)
            self.assertEqual(actual['qi'], skill_qi_cost(key, 2))
            self.assertEqual(actual['next_qi'], skill_qi_cost(key, 3))

    def test_workshop_uses_existing_unlocks_points_and_save_order(self):
        game = Campaign(23, interactive=True)
        game.phase = 'ready'
        fighter = next(f for f in game.guild.fighters if f.role == 0)
        fighter.lv = 5
        original = game.member_detail(fighter.fid)
        self.assertEqual(original['slots'], 3)
        self.assertEqual(original['max_qi'], unit(fighter, 0, 'front', ()).max_qi)
        roster = prebattle.view(game)['roster']
        planned = next(card for card in roster if card['id'] == fighter.fid)
        self.assertEqual(planned['skill_catalog'], original['skills'])
        self.assertEqual({s['id'] for s in planned['skills']},
                         {s['id'] for s in original['skills'] if s['unlocked']})
        locked = [skill for skill in original['skills'] if not skill['unlocked']]
        self.assertTrue(locked)
        with self.assertRaises(ValueError):
            game.equip(fighter.fid, [locked[0]['id']])
        cash = game.guild.cash
        trained = game.train_skill(fighter.fid, 'wall')
        wall = next(skill for skill in trained['skills'] if skill['id'] == 'wall')
        self.assertEqual(wall['rank'], 1)
        self.assertEqual(wall['qi'], SKILLS['wall'].cost - 2)
        self.assertEqual(trained['points'], original['points'] - 1)
        game.equip(fighter.fid, ['taunt', 'wall'])
        restored = load_save(create_save(game))
        self.assertEqual(restored.member_detail(fighter.fid)['equipped'], ('taunt', 'wall'))
        self.assertEqual(restored.guild.cash, cash)
        self.assertEqual(next(s['qi'] for s in prebattle.fighter_card(fighter)['skills']
                              if s['id'] == 'wall'), wall['qi'])
