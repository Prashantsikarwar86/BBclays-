import { useEffect, useRef, useState } from "react";

const brands = [
  "Apple", "Samsung", "Sony", "Dell", "HP", "Lenovo", "ASUS", "Acer", "Microsoft", "LG", "OnePlus", "Google"
];

const BrandScroller = () => {
  const duplicatedBrands = [...brands, ...brands];
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);

  const handleError = (brand: string) => {
    setBroken((prev) => ({ ...prev, [brand]: true }));
  };
  
  useEffect(() => {
    const step = () => {
      if (paused) return;
      const el = trackRef.current;
      if (!el) return;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      if (atEnd) {
        el.scrollTo({ left: 0 });
      } else {
        el.scrollBy({ left: 1.5, behavior: "smooth" });
      }
    };
    const id = setInterval(step, 30);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <section className="py-8 bg-gray-50">
      <div className="container mx-auto px-4">
        <div className="text-center mb-6">
          <h3 className="font-display text-xl font-bold text-gray-900">
            Our Partners in <span className="text-blue-600">Green Crime</span>
          </h3>
        </div>
        <div className="relative">
          <div
            ref={trackRef}
            className="w-full overflow-x-auto scrollbar-none"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <div className="flex gap-6 px-2 py-3">
              {duplicatedBrands.map((brand, index) => (
                <div key={`${brand}-${index}`} className="flex-shrink-0 min-w-[160px] h-20 bg-white rounded-lg flex items-center justify-center p-4">
                  {broken[brand] ? (
                    <span className="text-gray-600 font-semibold">{brand}</span>
                  ) : (
                    <img
                      src={`https://logo.clearbit.com/${brand.toLowerCase().replace(/\s+/g, '')}.com`}
                      alt={brand}
                      className="max-h-12 max-w-[140px] object-contain"
                      onError={() => handleError(brand)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BrandScroller;
