'use client'

import { AddCircleSmallIcon } from "@/components/icons/add_circle_small";
import { EditIcon } from "@/components/icons/edit"
import { BoxShadow } from "@/components/reusable/box_shadow"
import { Button } from "@/components/reusable/button"
import { useCurrentUser } from "@/lib/auth-context";

export const AccountPanel = () => {
  const { user } = useCurrentUser();
  const name = user?.name ?? "Guest User";
  const email = user?.email ?? "No email provided";
  const phoneNumber = user?.phoneNo ?? "No phone number provided";

  return (
    <div className="md:pb-[120px] sm:pb-16 pb-10">
      <h3 className="mb-4 font-bold capitalize md:text-[32px] sm:text-2xl text-xl">
        account
      </h3>
      <BoxShadow className="px-6 py-8 w-full shadow-light flex flex-col gap-y-8">
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75 capitalize">name</p>
            <p className="text-lg md:text-xl font-semibold">{name}</p>
          </div>
          <Button
            label="Change"
            icon={<EditIcon />}
            className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
          />
        </div>
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75 capitalize">email</p>
            <p className="text-lg md:text-xl font-semibold">{email}</p>
          </div>
          <div className="flex md:flex-row md:items-center gap-2 flex-col">
            <Button
              label="Add another email"
              icon={<AddCircleSmallIcon />}
              className="h-12 md:w-[185px] w-full flex items-center justify-center gap-1 text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
            />
            <Button
              label="Change"
              icon={<EditIcon />}
              className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
            />
          </div>
        </div>
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75 capitalize">password</p>
            <p className="text-lg md:text-xl font-semibold">••••••••</p>
          </div>
          <Button
            label="Change"
            icon={<EditIcon />}
            className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
          />
        </div>
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75 capitalize">phone number</p>
            <p className="text-lg md:text-xl font-semibold">{phoneNumber}</p>
          </div>
          <Button
            label="Change"
            icon={<EditIcon />}
            className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
          />
        </div>
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75 capitalize">address</p>
            <p className="text-lg md:text-xl font-semibold">N/A</p>
          </div>
          <Button
            label="Change"
            icon={<EditIcon />}
            className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
          />
        </div>
        <div className="flex md:items-center md:justify-between md:flex-row flex-col gap-3">
          <div>
            <p className="text-sm md:text-base opacity-75">Date of birth</p>
            <p className="text-lg md:text-xl font-semibold">N/A</p>
          </div>
          <Button
            label="Change"
            icon={<EditIcon />}
            className="h-12 md:w-[140px] w-full flex items-center justify-center text-xs md:text-sm rounded-sm border border-mint-green-100 hover:bg-mint-green-50"
          />
        </div>
      </BoxShadow>
    </div>
  );
}
