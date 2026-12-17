"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  CardCvcElement,
  CardExpiryElement,
  CardNumberElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { toast, ToastContainer } from "react-toastify";
import type { CardDetails } from "@/app/generated/prisma/client";
import { AddCard } from "@/components/reusable/add_card";
import { DeleteCardButton } from "@/components/reusable/delete_card_button";
import {
  createSetupIntent,
  getCardInfo,
  saveCardFromSetup,
} from "@/lib/actions/card-actions";
import { Button } from "@/components/reusable/button";
import { Select } from "antd";
import { autoCapitalizeWords, cleanCardName, inputClassName } from "@/utils/inputClassName";
import { CloseIcon } from "@/components/icons/close";
import countryList from "react-select-country-list";

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
);

type NewCardFormProps = {
  onClose: () => void;
  onSaved: () => void;
};

const stripeOptions = {
  style: {
    base: {
      color: "#1c1b1f",
      fontSize: "16px",
      fontFamily: "Montserrat, sans-serif",
      lineHeight: "24px",
    },
  },
  classes: {
    base: "outline-none w-full",
    invalid: "text-red-500",
  },
};

const fieldClass =
  "h-14 border border-blackish-green-20 rounded-tl-sm rounded-tr-sm pl-3";

export const NewCardForm = ({ onClose, onSaved }: NewCardFormProps) => {
  const stripe = useStripe();
  const elements = useElements();
  const countryOptions = useMemo(() => countryList().getData(), []);
  const [cardName, setCardName] = useState("");
  const [country, setCountry] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const card = elements?.getElement(CardNumberElement);
    if (!stripe || !card) return;

    const name = autoCapitalizeWords(cardName.trim());
    if (!name || !country) {
      toast.error("Enter the name on the card and select a country.");
      return;
    }

    setSaving(true);
    try {
      const intent = await createSetupIntent();
      if (!intent.success || !intent.clientSecret) {
        toast.error("Could not start card setup.");
        return;
      }

      const { error, setupIntent } = await stripe.confirmCardSetup(
        intent.clientSecret,
        {
          payment_method: {
            card,
            billing_details: { name, address: { country } },
          },
        },
      );
      if (error) {
        toast.error(error.message);
        return;
      }

      const result = await saveCardFromSetup(setupIntent.id, name, country);
      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success("Card added!");
      onSaved();
      onClose();
    } catch (error) {
      console.error("Card setup failed", error);
      toast.error("An unexpected error occurred.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-xs flex items-center justify-center z-100 p-4 font-montserrat">
      <div className="bg-white rounded-2xl shadow-light p-8 lg:px-16 lg:pb-16 w-full max-w-[640px] max-h-[90vh] flex flex-col">
        <div className="flex justify-end">
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer w-6 h-6 flex items-center justify-center rounded-full hover:bg-blackish-green-10/50"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 min-h-0 hide_scroll">
          <h2 className="font-bold text-2xl md:text-4xl text-black mb-12">
            Add a new Card
          </h2>

          <form onSubmit={handleSubmit}>
            <div className="flex flex-col gap-y-6 mb-10">
              <fieldset className={fieldClass}>
                <legend className="text-sm capitalize">card number</legend>
                <CardNumberElement
                  options={{
                    ...stripeOptions,
                    showIcon: true,
                    disableLink: true,
                  }}
                />
              </fieldset>

              <div className="flex flex-col lg:flex-row gap-6">
                <fieldset className={`${fieldClass} w-full lg:w-1/2`}>
                  <legend className="text-sm capitalize">exp. date</legend>
                  <CardExpiryElement options={stripeOptions} />
                </fieldset>
                <fieldset className={`${fieldClass} w-full lg:w-1/2`}>
                  <legend className="text-sm uppercase">cvc</legend>
                  <CardCvcElement options={stripeOptions} />
                </fieldset>
              </div>

              <fieldset className={fieldClass}>
                <legend className="text-sm">Name on Card</legend>
                <input
                  type="text"
                  placeholder="Type your name"
                  maxLength={50}
                  autoCapitalize="words"
                  className={inputClassName}
                  value={cardName}
                  onChange={(e) => setCardName(cleanCardName(e.target.value))}
                />
              </fieldset>

              <fieldset className={`${fieldClass} select_wrapper`}>
                <legend className="text-sm">Country or Region</legend>
                <Select
                  options={countryOptions}
                  value={country || undefined}
                  placeholder="Select country"
                  allowClear
                  showSearch={{ optionFilterProp: "label" }}
                  className="w-full"
                  onChange={(value?: string) => setCountry(value ?? "")}
                />
              </fieldset>
            </div>

            <Button
              type="submit"
              label={saving ? "saving..." : "add card"}
              disabled={saving || !stripe}
              className="bg-mint-green-100 capitalize text-sm font-semibold w-full mb-4 h-12 rounded disabled:opacity-60 disabled:cursor-not-allowed"
            />
            <p className="text-center text-xs opacity-75">
              By adding this card, you allow us to save it with Stripe for
              future payments you make.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export const PaymentsPanel = () => {
  const [cards, setCards] = useState<CardDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const loadCards = async () => {
    const result = await getCardInfo();
    if (result.success) setCards(result.cards);
  };

 useEffect(() => {
   let ignore = false;

   getCardInfo().then((result) => {
     if (ignore) return;
     if (result.success) setCards(result.cards);
     setLoading(false);
   });

   return () => {
     ignore = true;
   };
 }, []);

  return (
    <section className="font-montserrat md:pb-[120px] sm:pb-16 pb-10">
      <h2 className="mb-4 text-3xl font-bold">Payment methods</h2>
      <div className="grid gap-6 rounded-2xl bg-white p-6 shadow-light sm:grid-cols-2 lg:grid-cols-3">
        {loading && (
          <div className="h-52 animate-pulse rounded-xl bg-mint-green-100/40" />
        )}

        {cards.map((card) => (
          <div
            key={card.id}
            className="flex h-52 flex-col justify-between rounded-xl bg-mint-green-100 p-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold">**** **** ****</p>
                <p className="text-3xl font-bold">{card.last4}</p>
              </div>
              <DeleteCardButton
                cardId={card.id}
                onDeleted={(id) =>
                  setCards((prev) => prev.filter((c) => c.id !== id))
                }
              />
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs">Valid Thru</p>
                <p className="text-xl font-bold">
                  {String(card.expMonth).padStart(2, "0")}/
                  {String(card.expYear).slice(2)}
                </p>
              </div>
              <span className="rounded bg-blackish-green px-3 py-1 text-sm font-bold uppercase italic text-mint-green-100">
                {card.cardType}
              </span>
            </div>
          </div>
        ))}

        <AddCard onClick={() => setShowForm(true)} />
      </div>

      {showForm && (
        <Elements stripe={stripePromise}>
          <NewCardForm onClose={() => setShowForm(false)} onSaved={loadCards} />
        </Elements>
      )}
      <ToastContainer position="top-center" theme="dark" />
    </section>
  );
};
