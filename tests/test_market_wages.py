import unittest
from unittest.mock import patch

from campaign import Campaign
import moonpa_economy_v15_1 as economy
from moonpa_savegame import create_save, load_save


class MarketWageTests(unittest.TestCase):
    def test_wage_premium_accelerates_and_fa_contract_uses_the_quote(self):
        game = Campaign(23)
        world = game.world
        fighter = world.fa[0]
        fighter.role = 2
        fighter.lv = 10
        fighter.age = 24
        rates = []
        for grade, ca in enumerate((100, 120, 140, 160, 180), start=1):
            fighter.ca, fighter.pa = ca, ca+20
            fighter.development.observed_pa_grade = grade
            rates.append(economy.market_wage(fighter))
        self.assertEqual(rates, [19, 32, 54, 94, 164])

        world.money.credit(game.guild, 10000, 'test_funds')
        quote = world.free_agent_terms(game.guild, fighter)
        self.assertEqual((quote['wage'], quote['fee']), (174, 6870))
        current = game.guild.fighters[0]
        current_wage = current.wage
        with patch.object(world.rng, 'random', return_value=0):
            self.assertTrue(world.new_contract(game.guild, fighter, 1, years=2))
        self.assertEqual(fighter.wage, quote['wage'])
        self.assertEqual(current.wage, current_wage)
        world.money.reconcile()

    def test_fa_commitment_does_not_change_price_or_weekly_wage(self):
        game = Campaign(23, interactive=True)
        game.phase = 'fa'
        target = max(game.world.fa, key=lambda f: f.ca)
        game.world.money.credit(game.guild,10000,'test_funds')
        original = create_save(game)
        for years in (1,5):
            restored = load_save(original)
            fighter = next(f for f in restored.world.fa if f.fid==target.fid)
            quote = restored.free_agent_quote(fighter)
            cash = restored.guild.cash
            with patch.object(restored.world.rng,'random',return_value=0):
                result = restored.recruit(1,1,fighter.fid,years)
            self.assertEqual((result['status'],result['fee'],result['wage'],result['contract_end']),
                             ('signed',quote['fee'],quote['wage'],1+years))
            self.assertEqual(restored.guild.cash,cash-quote['fee'])
            self.assertEqual(restored.overview()['player_journal']['difference'],0)

    def test_competing_ai_signs_from_the_same_pool_and_saves_major_deals(self):
        for tier in (3,4):
            with self.subTest(tier=tier):
                game = Campaign(23, interactive=True)
                world = game.world
                buyer = next(g for g in world.guilds.values() if g is not game.guild and g.tier==tier)
                world.money.credit(buyer,50000,'test_funds')
                target = world.fa[0]
                target.ca, target.pa = 155, 180
                quote = world.free_agent_terms(buyer,target)
                cash = buyer.cash
                ranking = economy.select_offer
                with patch.object(economy,'select_offer',side_effect=lambda g,w,**opts:
                        [f for f in ranking(g,w,**opts) if f is target] if g is buyer else []), \
                     patch.object(world.rng,'random',return_value=0):
                    economy.compete_for_free_agents(world,1,1)
                self.assertIn(target,buyer.fighters)
                self.assertNotIn(target,world.fa)
                self.assertEqual(buyer.cash,cash-quote['fee'])
                self.assertEqual(game.recruit(1,1,target.fid,1)['status'],'unavailable')
                news = load_save(create_save(game)).overview()['market_news']
                self.assertEqual(len(news),1)
                self.assertEqual((news[0]['fighter'],news[0]['buyer_tier'],news[0]['fee'],news[0]['seller']),
                                 (target.name,tier,quote['fee'],None))
                world.money.reconcile()

    def test_signed_transfer_makes_news_and_legacy_save_still_opens(self):
        game = Campaign(23, interactive=True)
        world = game.world
        del world.market_news
        self.assertEqual(load_save(create_save(game)).overview()['market_news'],[])
        seller, buyer = list(g for g in world.guilds.values() if g is not game.guild)[:2]
        fighter = seller.fighters[0]
        world.money.credit(buyer,2000,'test_funds')
        self.assertTrue(world.trade(seller,buyer,fighter,1100,[],1))
        self.assertFalse(world.trade(buyer,seller,fighter,1100,[],1))
        news = game.overview()['market_news']
        self.assertEqual(len(news),1)
        self.assertEqual((news[0]['seller'],news[0]['buyer'],news[0]['fee']),(seller.name,buyer.name,1100))

    def test_ai_reserves_payroll_for_existing_contracts(self):
        game = Campaign(23, interactive=True)
        world = game.world
        guild = next(g for g in world.guilds.values() if g.tier==1)
        expiring = next(f for f in guild.fighters if f.age<33)
        existing = next(f for f in guild.fighters if f is not expiring and f.age<33)
        for fighter in guild.fighters:
            fighter.contract_end = 3
        expiring.contract_end = 1
        remaining_payroll = guild.wage_total()-expiring.wage
        budget_for = economy.ai_payroll_budget
        with patch.object(economy, 'ai_payroll_budget', side_effect=lambda w,g:
                remaining_payroll if g is guild else budget_for(w,g)):
            economy.annual_rollover(world, 1, interactive=True)
        self.assertNotIn(expiring, guild.fighters)
        self.assertIn(existing, guild.fighters)
        self.assertGreater(world.stats['renewal_budget_release'], 0)
        economy.assert_world(world)

    def test_losing_territory_reduces_ai_contract_budget(self):
        game = Campaign(23)
        world = game.world
        guild = next(g for g in world.guilds.values() if g.tier==1 and
                     sum(z.owner==g.gid for z in world.zones)>=2)
        owned_budget = economy.ai_payroll_budget(world, guild)
        for zone in world.zones:
            if zone.owner == guild.gid:
                zone.owner = None
        self.assertLess(economy.ai_payroll_budget(world, guild), owned_budget)
