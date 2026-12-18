
import { Price } from "@/components/currency/currency";
import { Button } from "@/components/reusable/button";
import { formatDateTime, getDate, getDuration } from "@/helpers/convertNumberToTime";
import { FlightOffer } from "@/types/flight_type";
import { FLIGHT_DETAIL_PATH } from "@/utils/page_routes";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

type segmentDataProps = {
  offers: FlightOffer;
  adultCount: number;
  childCount: number;
  infantCount: number;
};

export const SegmentData = ({
  offers,
  adultCount,
  infantCount,
  childCount,
}: segmentDataProps) => {

  const router = useRouter()
  const [isPending, startTransition] = useTransition();
  
  if (!offers) return [];
  
  const hasMultipleSegments = (offers?.segments?.length ?? 0) > 1;
  const departCode = offers.segments?.[0].departure_airport_code;
  const arrivalCode =
    offers.segments?.[offers.segments.length - 1].arrival_airport_code;

  const firstArrivalCode = offers.segments?.[0].arrival_airport_code;

  let reassignedArrivalCode: string | undefined = "";

  const lastDepartCode =
    offers.segments?.[offers.segments.length - 1].departure_airport_code;

  if (firstArrivalCode === lastDepartCode) {
    reassignedArrivalCode = firstArrivalCode;
  } else {
    reassignedArrivalCode = arrivalCode;
  }

  const tripType = offers.trip_type === 'ROUND_TRIP' ? 'Round Trip' : 'One way';

  const departDate = getDate(offers.segments?.[0].departure_time);

  const arrivalDate = getDate(
    offers.segments?.[offers.segments.length - 1].arrival_time,
  );

  const cabin = offers.branded_fareinfo?.cabin_class;

  const flightKey = offers.flight_key

  let segmentDetailUrl = ''

  if(hasMultipleSegments) {
    segmentDetailUrl = `${FLIGHT_DETAIL_PATH}/${flightKey}?from=${departCode}&to=${reassignedArrivalCode}&depart=${departDate}&return=${arrivalDate}&trip=${tripType}&cabin=${cabin}&adults=${adultCount}&child=${childCount}&infant=${infantCount}&token=${offers.token}`;
  }  else {
    segmentDetailUrl = `${FLIGHT_DETAIL_PATH}/${flightKey}?from=${departCode}&to=${reassignedArrivalCode}&depart=${departDate}&trip=${tripType}&cabin=${cabin}&adults=${adultCount}&child=${childCount}&infant=${infantCount}&token=${offers.token}`;
  }

  const handleNavigate = () => {
    startTransition(() => {
      router.push(segmentDetailUrl);
    });
  };


  return (
    <div className="w-full flex flex-col md:flex-row md:justify-between md:items-stretch gap-4 md:gap-0 font-montserrat">
      <div className="md:w-[calc(100%-25%)] w-full md:py-6 md:pr-4 md:border-r border-r-blackish-green/25 flex flex-col gap-y-4 justify-center">
        {offers.segments?.map((segment, index) => {
          //get the data from the first leg to show the data for carrier
          const carrier = segment.marketingCarrier;

          const stopCount = Math.max(0, (segment.legs?.length ?? 1) - 1);
          const stopLabel =
            stopCount === 0
              ? "non stop"
              : stopCount === 1
                ? "1 stop"
                : `${stopCount} stops`;

          if (!carrier) return null;

          return (
            <div key={index}>
              <div className="flex justify-between items-center md:items-start relative">
                <div className="md:flex md:gap-6 gap-1.5 hidden">
                  <Image
                    src={carrier.logo?.trim() || "/flights/airplane-ticket.png"}
                    alt={`${carrier.name} logo`}
                    width={100}
                    height={40}
                    loading="eager"
                    className="w-[50px] h-[50px]"
                  />
                  <div className="flex flex-col">
                    <p className="font-semibold">
                      {formatDateTime(segment.departure_time)} -{" "}
                      {formatDateTime(segment.arrival_time)}
                    </p>
                    <p className="text-sm opacity-40">{carrier.name}</p>
                  </div>
                </div>
                {index === 0 && (
                  <p className="text-sm font-semibold opacity-78 hidden md:block">
                    {stopLabel}
                  </p>
                )}
                <div className="md:flex flex-col hidden">
                  <p className="opacity-78 font-semibold">
                    {getDuration(segment.departure_time, segment.arrival_time)}
                  </p>
                  <p className="text-sm opacity-40">
                    {segment.departure_airport_code} -{" "}
                    {segment.arrival_airport_code}
                  </p>
                </div>
                <div className="flex md:hidden flex-col md:items-center items-start gap-0.5">
                  <Image
                    src={carrier.logo?.trim() || "/flights/airplane-ticket.png"}
                    alt={`${carrier.name} logo`}
                    width={24}
                    height={20}
                    loading="eager"
                    className="w-6 h-5"
                  />
                  <small className="text-[10px] opacity-40">
                    {carrier.name}
                  </small>
                </div>
                <div className="flex md:hidden flex-col">
                  <small className="text-xs font-semibold">
                    {formatDateTime(segment.departure_time)}
                  </small>
                  <small className="text-xs opacity-40">
                    {segment.departure_airport_code}
                  </small>
                </div>
                <div className="md:hidden flex flex-col items-center gap-y-2">
                  {index === 0 && (
                    <small className="text-[10px] font-medium opacity-78 block md:hidden">
                      {stopLabel}
                    </small>
                  )}
                  <hr className="min-w-16 bg-blackish-green opacity-50" />
                  <small className="text-[10px] opacity-78">
                    {getDuration(segment.departure_time, segment.arrival_time)}
                  </small>
                </div>
                <div className="flex md:hidden flex-col">
                  <small className="text-xs font-semibold">
                    {formatDateTime(segment.arrival_time)}
                  </small>
                  <small className="text-xs opacity-40">
                    {segment.arrival_airport_code}
                  </small>
                </div>
              </div>
              {segment.operatingCarrier &&
                segment.operatingCarrier.id !== carrier.id && (
                  <small className="opacity-35 md:text-xs text-[10px] block">
                    <i>Operated by {segment.operatingCarrier.name}</i>
                  </small>
                )}
            </div>
          );
        })}
      </div>
      <div className="md:w-1/4 md:max-w-1/4 md:py-6 md:pl-4 flex md:flex-col items-center md:items-start md:justify-end gap-x-6 md:gap-x-0">
        <div className="mb-4 flex flex-col gap-y-1.5">
          <Price
            amount={offers.price_breakdown?.total_amount ?? 0}
            className="text-salmon-100 font-bold md:text-2xl text-xl"
          />
          <small className="text-xs font-medium- opacity-75">
            {offers.segments?.[0].cabin_class}
          </small>
        </div>
        <Button
          type="button"
          className={`capitalize h-12 w-full bg-mint-green-100 text-sm font-semibold hidden md:flex items-center justify-center rounded hover:bg-blackish-green hover:text-white disabled:opacity-60 disabled:cursor-not-allowed`}
          label={isPending ? "loading..." : "view deal"}
          disabled={isPending}
          onClick={handleNavigate}
        />
        <Button
          type="button"
          className={`capitalize h-10 w-full bg-mint-green-100 text-sm font-semibold flex md:hidden items-center justify-center rounded hover:bg-blackish-green hover:text-white disabled:opacity-60 disabled:cursor-not-allowed`}
          label={isPending ? "loading..." : "view"}
          disabled={isPending}
          onClick={handleNavigate}
        />
      </div>
    </div>
  );
};
