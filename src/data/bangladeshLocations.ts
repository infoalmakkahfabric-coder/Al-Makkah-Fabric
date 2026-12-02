import { DeliveryZone } from '../types/ecommerce';

export interface DivisionData {
  name: string;
  en: string;
  districts: {
    name: string;
    en: string;
    upazilas: {
      name: string;
      areas: string[];
    }[];
  }[];
}

export const BANGLADESH_LOCATIONS: DivisionData[] = [
  {
    name: 'ঢাকা',
    en: 'Dhaka',
    districts: [
      {
        name: 'ঢাকা',
        en: 'Dhaka',
        upazilas: [
          {
            name: 'ঢাকা উত্তর সিটি কর্পোরেশন',
            areas: [
              'বসুন্ধরা আবাসিক এলাকা (ব্লক A–M)',
              'গুলশান ১ ও ২',
              'বনানী ও মহাখালী',
              'উত্তরা (সেক্টর ১–১৪)',
              'মিরপুর (১, ২, ৬, ১০, ১১, ১২, ১৪)',
              'মোহাম্মদপুর ও লালমাটিয়া',
              'ধানমন্ডি (১–১৫)',
              'বাড্ডা ও আফতাবনগর',
              'রামপুরা ও বনশ্রী',
              'খিলক্ষেত ও নিকুঞ্জ',
              'বারিধারা ও বসুন্ধরা রোড',
              'শ্যামলী ও আদাবর',
              'তেজগাঁও ও ফার্মগেট',
              'পল্লবী ও কালশী',
            ],
          },
          {
            name: 'ঢাকা দক্ষিণ সিটি কর্পোরেশন',
            areas: [
              'মতিঝিল ও দিলকুশা',
              'পল্টন ও সেগুনবাগিচা',
              'মালিবাগ ও মৌচাক',
              'খিলগাঁও ও বাসাবো',
              'ওয়ারী ও গেন্ডারিয়া',
              'লালবাগ ও চকবাজার',
              'যাত্রাবাড়ী ও শনির আখড়া',
              'নিউমার্কেট ও আজিমপুর',
              'কলাবাগান ও গ্রিন রোড',
              'হাজারীবাগ ও কামরাঙ্গীরচর',
              'ডেমরা ও মাতুয়াইল',
            ],
          },
          { name: 'সাভার', areas: ['সাভার বাজার', 'আশুলিয়া', 'বাইপাইল', 'বিরুলিয়া', 'হেমায়েতপুর'] },
          { name: 'কেরানীগঞ্জ', areas: ['জিনজিরা', 'কদমতলী', 'হাসানাবাদ', 'আটিবাজার'] },
          { name: 'ধামরাই', areas: ['ধামরাই পৌরসভা', 'কালামপুর'] },
          { name: 'দোহার ও নবাবগঞ্জ', areas: ['জয়পাড়া', 'বান্দুরা'] },
        ],
      },
      {
        name: 'গাজীপুর',
        en: 'Gazipur',
        upazilas: [
          { name: 'গাজীপুর সদর / টঙ্গী', areas: ['টঙ্গী স্টেশন রোড', 'বোর্ডবাজার', 'চৌরাস্তা', 'জয়দেবপুর'] },
          { name: 'কালিয়াকৈর', areas: ['কালিয়াকৈর বাজার', 'সফিপুর', 'মৌচাক'] },
          { name: 'শ্রীপুর', areas: ['মাওনা চৌরাস্তা', 'শ্রীপুর বাজার'] },
          { name: 'কাপাসিয়া ও কালীগঞ্জ', areas: ['কাপাসিয়া সদর', 'কালীগঞ্জ'] },
        ],
      },
      {
        name: 'নারায়ণগঞ্জ',
        en: 'Narayanganj',
        upazilas: [
          { name: 'নারায়ণগঞ্জ সদর', areas: ['চাষাড়া', 'ফতুল্লা', 'সিদ্ধিরগঞ্জ', 'সাইনবোর্ড'] },
          { name: 'রূপগঞ্জ', areas: ['ভুলতা গাউছিয়া', 'তারাবো', 'কাঞ্চন'] },
          { name: 'সোনারগাঁও ও আড়াইহাজার', areas: ['মোগরাপাড়া', 'আড়াইহাজার'] },
        ],
      },
      {
        name: 'নরসিংদী',
        en: 'Narsingdi',
        upazilas: [
          { name: 'নরসিংদী সদর', areas: ['সদর রোড', 'মাধবদী', 'ভেলানগর'] },
          { name: 'পলাশ, শিবপুর ও রায়পুরা', areas: ['ঘোড়াশাল', 'শিবপুর', 'রায়পুরা'] },
        ],
      },
      {
        name: 'টাঙ্গাইল',
        en: 'Tangail',
        upazilas: [
          { name: 'টাঙ্গাইল সদর', areas: ['সদর বাজার', 'সন্তোষ', 'করটিয়া'] },
          { name: 'মির্জাপুর, মধুপুর ও কালিহাতী', areas: ['মির্জাপুর', 'মধুপুর', 'এলেঙ্গা'] },
        ],
      },
      { name: 'মানিকগঞ্জ', en: 'Manikganj', upazilas: [{ name: 'মানিকগঞ্জ সদর', areas: ['বাসস্ট্যান্ড', 'সিংগাইর', 'সাটুরিয়া'] }] },
      { name: 'মুন্সিগঞ্জ', en: 'Munshiganj', upazilas: [{ name: 'মুন্সিগঞ্জ সদর', areas: ['সদর', 'শ্রীনগর', 'সিরাজদিখান', 'মাওয়া'] }] },
      { name: 'ফরিদপুর', en: 'Faridpur', upazilas: [{ name: 'ফরিদপুর সদর', areas: ['ভাঙ্গা', 'বোয়ালমারী', 'মধুখালী'] }] },
      { name: 'কিশোরগঞ্জ', en: 'Kishoreganj', upazilas: [{ name: 'কিশোরগঞ্জ সদর', areas: ['ভৈরব', 'কুলিয়ারচর', 'বাজিতপুর'] }] },
      { name: 'গোপালগঞ্জ', en: 'Gopalganj', upazilas: [{ name: 'গোপালগঞ্জ সদর', areas: ['টুঙ্গিপাড়া', 'কোটালীপাড়া'] }] },
      { name: 'মাদারীপুর', en: 'Madaripur', upazilas: [{ name: 'মাদারীপুর সদর', areas: ['শিবচর', 'কালকিনি'] }] },
      { name: 'রাজবাড়ী', en: 'Rajbari', upazilas: [{ name: 'রাজবাড়ী সদর', areas: ['পাংশা', 'গোয়ালন্দ'] }] },
      { name: 'শরীয়তপুর', en: 'Shariatpur', upazilas: [{ name: 'শরীয়তপুর সদর', areas: ['জাজিরা', 'নড়িয়া'] }] },
    ],
  },
  {
    name: 'চট্টগ্রাম',
    en: 'Chattogram',
    districts: [
      {
        name: 'চট্টগ্রাম',
        en: 'Chattogram',
        upazilas: [
          { name: 'চট্টগ্রাম মহানগর', areas: ['জিইসি মোড়', 'নাসিরাবাদ', 'আগ্রাবাদ', 'হালিশহর', 'চকবাজার', 'খুলশী', 'পাঁচলাইশ', 'মুরাদপুর', 'বহদ্দারহাট', 'পতেঙ্গা'] },
          { name: 'হাটহাজারী, পটিয়া ও সীতাকুণ্ড', areas: ['হাটহাজারী', 'পটিয়া', 'সীতাকুণ্ড', 'মীরসরাই'] },
        ],
      },
      { name: 'কক্সবাজার', en: 'Coxs Bazar', upazilas: [{ name: 'কক্সবাজার সদর', areas: ['কলাতলী', 'লিংক রোড', 'চকরিয়া', 'টেকনাফ'] }] },
      { name: 'কুমিল্লা', en: 'Cumilla', upazilas: [{ name: 'কুমিল্লা সদর', areas: ['কান্দিরপাড়', 'টমছম ব্রিজ', 'চৌদ্দগ্রাম', 'দাউদকান্দি', 'লাকসাম'] }] },
      { name: 'নোয়াখালী', en: 'Noakhali', upazilas: [{ name: 'মাইজদী ও চৌমুহনী', areas: ['মাইজদী কোর্ট', 'চৌমুহনী', 'সোনাইমুড়ী', 'কোম্পানীগঞ্জ'] }] },
      { name: 'ফেনী', en: 'Feni', upazilas: [{ name: 'ফেনী সদর', areas: ['ট্রাংক রোড', 'মহিপাল', 'দাগনভূঞা', 'ছাগলনাইয়া'] }] },
      { name: 'ব্রাহ্মণবাড়িয়া', en: 'Brahmanbaria', upazilas: [{ name: 'ব্রাহ্মণবাড়িয়া সদর', areas: ['আশুগঞ্জ', 'কসবা', 'নবীনগর'] }] },
      { name: 'চাঁদপুর', en: 'Chandpur', upazilas: [{ name: 'চাঁদপুর সদর', areas: ['হাজীগঞ্জ', 'মতলব', 'কচুয়া'] }] },
      { name: 'লক্ষ্মীপুর', en: 'Lakshmipur', upazilas: [{ name: 'লক্ষ্মীপুর সদর', areas: ['রায়পুর', 'রামগঞ্জ'] }] },
      { name: 'রাঙ্গামাটি', en: 'Rangamati', upazilas: [{ name: 'রাঙ্গামাটি সদর', areas: ['তবলছড়ি', 'কাপ্তাই'] }] },
      { name: 'বান্দরবান', en: 'Bandarban', upazilas: [{ name: 'বান্দরবান সদর', areas: ['লামা', 'থানচি'] }] },
      { name: 'খাগড়াছড়ি', en: 'Khagrachari', upazilas: [{ name: 'খাগড়াছড়ি সদর', areas: ['দীঘিনালা', 'মাটিরাঙ্গা'] }] },
    ],
  },
  {
    name: 'সিলেট',
    en: 'Sylhet',
    districts: [
      {
        name: 'সিলেট',
        en: 'Sylhet',
        upazilas: [
          { name: 'সিলেট সদর / মহানগর', areas: ['জিন্দাবাজার', 'আম্বরখানা', 'শাহজালাল উপশহর', 'টিলাগড়', 'মদিনা মার্কেট', 'দক্ষিণ সুরমা'] },
          { name: 'বিয়ানীবাজার ও গোলাপগঞ্জ', areas: ['বিয়ানীবাজার', 'গোলাপগঞ্জ', 'বিশ্বনাথ'] },
        ],
      },
      { name: 'মৌলভীবাজার', en: 'Moulvibazar', upazilas: [{ name: 'মৌলভীবাজার সদর', areas: ['শ্রীমঙ্গল', 'কুলাউড়া', 'বড়লেখা'] }] },
      { name: 'হবিগঞ্জ', en: 'Habiganj', upazilas: [{ name: 'হবিগঞ্জ সদর', areas: ['শায়েস্তাগঞ্জ', 'মাধবপুর', 'নবীগঞ্জ'] }] },
      { name: 'সুনামগঞ্জ', en: 'Sunamganj', upazilas: [{ name: 'সুনামগঞ্জ সদর', areas: ['ছাতক', 'জগন্নাথপুর'] }] },
    ],
  },
  {
    name: 'রাজশাহী',
    en: 'Rajshahi',
    districts: [
      { name: 'রাজশাহী', en: 'Rajshahi', upazilas: [{ name: 'রাজশাহী মহানগর', areas: ['সাহেব বাজার', 'তালতলা', 'কাজলা', 'উপশহর', 'বাঘা', 'পুঠিয়া'] }] },
      { name: 'বগুড়া', en: 'Bogura', upazilas: [{ name: 'বগুড়া সদর', areas: ['সাতমাথা', 'শেরপুর', 'শিবগঞ্জ', 'দুপচাঁচিয়া'] }] },
      { name: 'পাবনা', en: 'Pabna', upazilas: [{ name: 'পাবনা সদর', areas: ['ঈশ্বরদী', 'সাঁথিয়া', 'সুজানগর'] }] },
      { name: 'সিরাজগঞ্জ', en: 'Sirajganj', upazilas: [{ name: 'সিরাজগঞ্জ সদর', areas: ['উল্লাপাড়া', 'শাহজাদপুর', 'বেলকুচি'] }] },
      { name: 'নাটোর', en: 'Natore', upazilas: [{ name: 'নাটোর সদর', areas: ['সিংড়া', 'বনপাড়া'] }] },
      { name: 'নওগাঁ', en: 'Naogaon', upazilas: [{ name: 'নওগাঁ সদর', areas: ['পত্নীতলা', 'মহাদেবপুর'] }] },
      { name: 'চাঁপাইনবাবগঞ্জ', en: 'Chapainawabganj', upazilas: [{ name: 'চাঁপাইনবাবগঞ্জ সদর', areas: ['শিবগঞ্জ', 'গোমস্তাপুর'] }] },
      { name: 'জয়পুরহাট', en: 'Joypurhat', upazilas: [{ name: 'জয়পুরহাট সদর', areas: ['পাঁচবিবি', 'আক্কেলপুর'] }] },
    ],
  },
  {
    name: 'খুলনা',
    en: 'Khulna',
    districts: [
      { name: 'খুলনা', en: 'Khulna', upazilas: [{ name: 'খুলনা মহানগর', areas: ['শিববাড়ী', 'সোনাডাঙ্গা', 'খালিশপুর', 'দৌলতপুর', 'ডুমুরিয়া'] }] },
      { name: 'যশোর', en: 'Jashore', upazilas: [{ name: 'যশোর সদর', areas: ['দড়াটানা', 'বেনাপোল', 'ঝিকরগাছা', 'নওয়াপাড়া'] }] },
      { name: 'কুষ্টিয়া', en: 'Kushtia', upazilas: [{ name: 'কুষ্টিয়া সদর', areas: ['মজমপুর', 'কুমারখালী', 'ভেড়ামারা'] }] },
      { name: 'সাতক্ষীরা', en: 'Satkhira', upazilas: [{ name: 'সাতক্ষীরা সদর', areas: ['তালা', 'কলারোয়া', 'শ্যামনগর'] }] },
      { name: 'ঝিনাইদহ', en: 'Jhenaidah', upazilas: [{ name: 'ঝিনাইদহ সদর', areas: ['কালীগঞ্জ', 'শৈলকুপা'] }] },
      { name: 'চুয়াডাঙ্গা', en: 'Chuadanga', upazilas: [{ name: 'চুয়াডাঙ্গা সদর', areas: ['আলমডাঙ্গা', 'দর্শনা'] }] },
      { name: 'বাগেরহাট', en: 'Bagerhat', upazilas: [{ name: 'বাগেরহাট সদর', areas: ['মোংলা', 'ফকিরহাট'] }] },
      { name: 'মাগুরা', en: 'Magura', upazilas: [{ name: 'মাগুরা সদর', areas: ['শ্রীপুর', 'শালিখা'] }] },
      { name: 'মেহেরপুর', en: 'Meherpur', upazilas: [{ name: 'মেহেরপুর সদর', areas: ['গাংনী'] }] },
      { name: 'নড়াইল', en: 'Narail', upazilas: [{ name: 'নড়াইল সদর', areas: ['লোহাগড়া'] }] },
    ],
  },
  {
    name: 'বরিশাল',
    en: 'Barishal',
    districts: [
      { name: 'বরিশাল', en: 'Barishal', upazilas: [{ name: 'বরিশাল মহানগর', areas: ['সদর রোড', 'বটতলা', 'নথুল্লাবাদ', 'গৌরনদী', 'বাকেরগঞ্জ'] }] },
      { name: 'পটুয়াখালী', en: 'Patuakhali', upazilas: [{ name: 'পটুয়াখালী সদর', areas: ['কুয়াকাটা', 'কলাপাড়া'] }] },
      { name: 'ভোলা', en: 'Bhola', upazilas: [{ name: 'ভোলা সদর', areas: ['চরফ্যাশন', 'লালমোহন'] }] },
      { name: 'পিরোজপুর', en: 'Pirojpur', upazilas: [{ name: 'পিরোজপুর সদর', areas: ['মঠবাড়িয়া', 'স্বরূপকাঠি'] }] },
      { name: 'বরগুনা', en: 'Barguna', upazilas: [{ name: 'বরগুনা সদর', areas: ['আমতলী', 'পাথরঘাটা'] }] },
      { name: 'ঝালকাঠি', en: 'Jhalokati', upazilas: [{ name: 'ঝালকাঠি সদর', areas: ['নলছিটি', 'রাজাপুর'] }] },
    ],
  },
  {
    name: 'রংপুর',
    en: 'Rangpur',
    districts: [
      { name: 'রংপুর', en: 'Rangpur', upazilas: [{ name: 'রংপুর মহানগর', areas: ['জাহাজ কোম্পানি মোড়', 'লালবাগ', 'মডার্ণ মোড়', 'মিঠাপুকুর', 'পীরগঞ্জ'] }] },
      { name: 'দিনাজপুর', en: 'Dinajpur', upazilas: [{ name: 'দিনাজপুর সদর', areas: ['বিরামপুর', 'পার্বতীপুর', 'হিলি'] }] },
      { name: 'নীলফামারী', en: 'Nilphamari', upazilas: [{ name: 'নীলফামারী সদর', areas: ['সৈয়দপুর', 'জলঢাকা'] }] },
      { name: 'গাইবান্ধা', en: 'Gaibandha', upazilas: [{ name: 'গাইবান্ধা সদর', areas: ['গোবিন্দগঞ্জ', 'পলাশবাড়ী'] }] },
      { name: 'কুড়িগ্রাম', en: 'Kurigram', upazilas: [{ name: 'কুড়িগ্রাম সদর', areas: ['উলিপুর', 'নাগেশ্বরী'] }] },
      { name: 'ঠাকুরগাঁও', en: 'Thakurgaon', upazilas: [{ name: 'ঠাকুরগাঁও সদর', areas: ['পীরগঞ্জ', 'রাণীশংকৈল'] }] },
      { name: 'পঞ্চগড়', en: 'Panchagarh', upazilas: [{ name: 'পঞ্চগড় সদর', areas: ['তেঁতুলিয়া', 'বোদা'] }] },
      { name: 'লালমনিরহাট', en: 'Lalmonirhat', upazilas: [{ name: 'লালমনিরহাট সদর', areas: ['পাটগ্রাম', 'হাতীবান্ধা'] }] },
    ],
  },
  {
    name: 'ময়মনসিংহ',
    en: 'Mymensingh',
    districts: [
      { name: 'ময়মনসিংহ', en: 'Mymensingh', upazilas: [{ name: 'ময়মনসিংহ মহানগর', areas: ['গাঙ্গিনারপাড়', 'চরপাড়া', 'ভালুকা', 'ত্রিশাল', 'মুক্তাগাছা'] }] },
      { name: 'জামালপুর', en: 'Jamalpur', upazilas: [{ name: 'জামালপুর সদর', areas: ['সরিষাবাড়ী', 'ইসলামপুর'] }] },
      { name: 'নেত্রকোণা', en: 'Netrokona', upazilas: [{ name: 'নেত্রকোণা সদর', areas: ['মোহনগঞ্জ', 'দুর্গাপুর'] }] },
      { name: 'শেরপুর', en: 'Sherpur', upazilas: [{ name: 'শেরপুর সদর', areas: ['নালিতাবাড়ী', 'শ্রীবরদী'] }] },
    ],
  },
];

export function resolveDeliveryZone(
  zones: DeliveryZone[],
  district: string,
  area: string
): DeliveryZone {
  const activeZones = zones.filter((z) => z.isActive);
  // 1. Exact area match
  if (area) {
    const areaMatch = activeZones.find((z) =>
      z.areas.some((a) => area.includes(a) || a.includes(area))
    );
    if (areaMatch) return areaMatch;
  }
  // 2. District match
  if (district) {
    const distMatch = activeZones.find((z) =>
      z.districts.some((d) => d.trim() === district.trim())
    );
    if (distMatch) return distMatch;
  }
  // 3. Default outside Dhaka fallback
  const defaultOutside = activeZones.find((z) => z.isDefaultOutside);
  if (defaultOutside) return defaultOutside;
  return (
    activeZones[0] || {
      id: 'outside-dhaka',
      name: 'ঢাকার বাইরে (সারা বাংলাদেশ)',
      charge: 120,
      estimatedDays: '২-৪ কার্যদিবস',
      districts: [],
      areas: [],
      isActive: true,
    }
  );
}

export function normalizeBdPhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+880')) return digits;
  if (digits.startsWith('880')) return `+${digits}`;
  if (digits.startsWith('01')) return `+88${digits}`;
  return digits;
}

export function toLocalBdPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return digits;
  }
  return digits;
}
