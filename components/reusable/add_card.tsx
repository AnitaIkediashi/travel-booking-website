import { AddWithCircle } from "../icons/add_with_circle";

type AddCardProps = {
  onClick: () => void;
  className?: string;
};
export const AddCard = ({ onClick, className }: AddCardProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full ${className} border-dashed border-2 border-mint-green-100 rounded-[15px] flex flex-col items-center justify-center gap-2.5 cursor-pointer font-montserrat py-4`}
    >
      <AddWithCircle />
      <small className="font-medium text-xs opacity-75">Add a new card</small>
    </button>
  );
};
