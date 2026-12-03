// const MainSection: React.FC = () => {
//   return (
//     <main>
//       <section className="relative overflow-hidden rounded-lg bg-card2">
//         <img
//           alt="Refer and Earn banner"
//           className="h-64 w-full object-cover"
//           height={400}
//           src="https://storage.googleapis.com/a1aa/image/D5zoSYv0jF2lxnNE3oanQP7k3_3aN38NNrufVu8-SH8.jpg"
//           width={1200}
//         />
//         <div className="absolute inset-0 flex flex-col items-center justify-center bg-black bg-opacity-50 text-center">
//           <h1 className="text-4xl font-bold">Refer and Earn</h1>
//           <p className="text-lg">
//             Refer a friend and earn a percentage of their trading fees.
//           </p>
//           <button className="mt-4 rounded-md bg-white px-6 py-2 text-black">
//             Manage Referrals
//           </button>
//         </div>
//       </section>
//     </main>
//   )
// }

// export default MainSection
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"

export default function MainSection() {
  return (
    <main>
      <section className="relative rounded-lg bg-card2">
        <Carousel className="">
          <CarouselContent>
            {Array.from({ length: 5 }).map((_, index) => (
              <CarouselItem key={index}>
                <div className="">
                  <Card>
                    <CardContent className="flex h-64 items-center justify-center p-6">
                      <div className="flex flex-col justify-center">
                        <span className="text-4xl font-semibold">
                          {index + 1}
                        </span>

                        <div className="absolute inset-0 flex flex-col items-center justify-center  bg-opacity-50 text-center">
                          <h1 className="text-4xl font-bold">Refer and Earn</h1>
                          <p className="text-lg">
                            Refer a friend and earn a percentage of their
                            trading fees.
                          </p>
                          <Button className="mt-4 rounded-md bg-white px-6 py-2 text-black">
                            Manage Referrals
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="hidden md:flex" />
          <CarouselNext className="hidden md:flex" />
        </Carousel>
      </section>
    </main>
  )
}
