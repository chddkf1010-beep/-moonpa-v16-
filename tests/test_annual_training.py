import unittest

from campaign import Campaign
from moonpa_growth import ATTRIBUTES
import moonpa_annual_training as annual
import moonpa_economy_v15_1 as economy
from moonpa_savegame import create_save, load_save


class AnnualTrainingTest(unittest.TestCase):
    def game(self):
        game = Campaign(23, interactive=True)
        game.phase = 'ready'
        return game

    def test_payment_is_once_in_journal_and_changes_no_attributes_immediately(self):
        game = self.game()
        opening = game.guild.cash
        roster = annual.snapshot(game.guild)
        with self.assertRaisesRegex(ValueError, '부족'):
            annual.choose(game, 1, 'joint')
        self.assertEqual(opening, game.guild.cash)
        self.assertTrue(annual.available(game))
        annual.choose(game, 1, 'body')
        self.assertEqual(roster, annual.snapshot(game.guild))
        game = load_save(create_save(game))
        self.assertEqual(opening-game.guild.cash, 1000)
        self.assertEqual(game.overview()['player_journal']['difference'], 0)
        self.assertEqual(game.world.player_journal['recent'][-1]['category'], 'annual_group_training')
        with self.assertRaises(ValueError):
            annual.choose(game, 1, 'body')
        self.assertEqual(opening-game.guild.cash, 1000)

    def test_body_applies_to_existing_growth_after_personal_focus(self):
        active, base = self.game(), self.game()
        annual.choose(active, 1, 'body')
        annual.choose(base, 1, 'defer')
        progress = []
        for game in (active, base):
            fighter = next(f for f in game.guild.fighters if f.ca < f.pa-.2)
            game.world.training_focus = {fighter.fid:'attack'}
            plan = dict(training=[fighter],second=[],attack=[],defend=[],missions=[],emergency=[])
            before = fighter.development.attributes.copy()
            economy.train_week(game.world,game.guild,plan,1,0)
            progress.append([end-start for start,end in zip(before,fighter.development.attributes)])
            rival = next(g for g in game.world.guilds.values() if g is not game.guild)
            self.assertEqual(annual.selected(game.world,rival), 'defer')
        for key,actual,original in zip(ATTRIBUTES,*progress):
            self.assertAlmostEqual(actual, original*(1.08 if key in ('defense','stamina') else 1), places=8)
        self.assertEqual(annual.experience('joint',24,battle=True), 26)
        self.assertEqual(annual.experience('joint',24,training=True), 24)
        self.assertEqual(annual.experience('inner',12,training=True), 13)

    def test_six_real_months_freeze_first_half_and_persist_ack(self):
        game = self.game()
        annual.choose(game, 1, 'defer')
        for month in range(1,7):
            game.submit_month(1,game.week,{})
            self.assertEqual(game.week_report['month'],month)
            if month<6:
                self.assertIsNone(game.overview()['annual_training']['half'])
                game.advance_phase('report')
        half = game.overview()['annual_training']
        self.assertTrue(half['half_pending'])
        self.assertGreater(half['half']['growth'],0)
        self.assertEqual(half['half']['start_week'],1)
        annual.acknowledge(game,1)
        restored = load_save(create_save(game))
        self.assertFalse(restored.overview()['annual_training']['half_pending'])
        self.assertEqual(restored.overview()['annual_training']['half'],half['half'])
        restored.advance_phase('report')
        restored.submit_month(1,restored.week,{})
        self.assertEqual(restored.overview()['annual_training']['half'],half['half'])

    def test_year_end_survives_rollover_and_can_choose_again(self):
        game = self.game()
        annual.choose(game, 1, 'body')
        for month in range(1,13):
            game.submit_month(game.season,game.week,{})
            if month<12:
                game.advance_phase('report')
        self.assertEqual(game.week_report['annual_growth']['name'], '체력 단련')
        review = game.season_contracts()
        if review:
            for member in review['pending']:
                game.decide_contract(1, game.week, member['id'], member['contract_end'])
            game.advance_phase('report')
        self.assertEqual(game.season,2)
        game = load_save(create_save(game))
        self.assertEqual(game.week_report['annual_growth']['season'],1)
        self.assertEqual(game.week_report['annual_growth']['cost'],1000)
        game.advance_phase('report')
        while game.phase=='draft':
            game.draft_pick(game.season,game.draft_round,None)
        game.advance_phase('fa')
        self.assertTrue(annual.available(game))
