import { NextResponse } from "next/server";
import Stripe from "stripe";

import { isPremium, requireUser } from "@/lib/auth/server";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { BILLING_TERMS } from "@/lib/billing/terms";
import { SITE_URL } from "@/lib/site";

function getStripe() {
  const apiKey = process.env.STRIPE_SECRET_KEY;

  if (!apiKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  return new Stripe(apiKey);
}

export async function POST() {
  if (!PREMIUM_SALES_ENABLED) {
    return NextResponse.json({ error: "sales_closed" }, { status: 410 });
  }

  const user = await requireUser();
  if (await isPremium(user.id)) {
    return NextResponse.redirect(`${SITE_URL}/pricing?already_premium=1`, {
      status: 303,
    });
  }

  const stripe = getStripe();
  const siteUrl = SITE_URL;
  const session = await stripe.checkout.sessions.create({
    cancel_url: `${siteUrl}/pricing`,
    customer_email: user.email ?? undefined,
    line_items: [{ price: process.env.STRIPE_PREMIUM_PRICE_ID!, quantity: 1 }],
    locale: "ja",
    metadata: { userId: user.id },
    subscription_data: {
      metadata: { userId: user.id },
      trial_period_days: BILLING_TERMS.trialDays,
      trial_settings: {
        end_behavior: { missing_payment_method: "cancel" },
      },
    },
    mode: "subscription",
    payment_method_types: ["card"],
    success_url: `${siteUrl}/?checkout=success`,
  });

  if (!session.url) {
    return NextResponse.json(
      { error: "checkout_url_missing" },
      { status: 500 },
    );
  }

  return NextResponse.redirect(session.url, { status: 303 });
}
