"use client";

import { BoxShadow } from "@/components/reusable/box_shadow";
import { useCurrentUser } from "@/lib/auth-context";
import { EditableRow } from "./editable_row";
import { EmailRow } from "./email_row";
import { PasswordRow } from "./password_row";

export const AccountPanel = () => {
  const { user } = useCurrentUser();
  if (!user) return null;

  const dob = user.dateOfBirth
    ? new Date(user.dateOfBirth).toLocaleDateString("en-GB", {
        timeZone: "UTC",
        dateStyle: "long",
      })
    : undefined;

  return (
    <div className="md:pb-[120px] sm:pb-16 pb-10">
      <h3 className="mb-4 font-bold capitalize md:text-[32px] sm:text-2xl text-xl">
        account
      </h3>
      <BoxShadow className="px-6 py-8 w-full shadow-light flex flex-col gap-y-8">
        <EditableRow label="name" field="name" value={user.name} />
        <EmailRow
          email={user.email}
          hasPassword={user.hasPassword}
          extraEmails={user.emails}
        />
        <PasswordRow hasPassword={user.hasPassword} />
        <EditableRow
          label="phone number"
          field="phoneNo"
          value={user.phoneNo}
          inputType="tel"
        />
        <EditableRow label="address" field="address" value={user.address} />
        <EditableRow
          label="date of birth"
          field="dateOfBirth"
          value={user.dateOfBirth}
          display={dob}
          inputType="date"
        />
      </BoxShadow>
    </div>
  );
};
