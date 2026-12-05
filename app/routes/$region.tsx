import type { LinksFunction, LoaderFunction, MetaFunction } from "remix";

import { Tabs, TabList, Tab, TabPanels, TabPanel } from "@reach/tabs";
import { useRouteData } from "remix";

import type { Region } from "../naaf";
import { fetchForecast, findRegion, NOT_AVAILABLE } from "../naaf";

import { Distribution } from "../components/distribution";
import { Layout } from "../components/layout";

import styles from "../styles/region.css";

export let handle = { hydrate: true };

export let meta: MetaFunction = ({ data }) => {
  return {
    title: data.name + " | Pollenvarsel",
  };
};

export let links: LinksFunction = () => {
  return [{ rel: "stylesheet", href: styles }];
};

export let loader: LoaderFunction = async ({ params }) => {
  const region = findRegion(await fetchForecast(), params.region);
  if (!region) {
    throw new Error(`Region "${params.region}" not found`);
  }
  return region;
};

export default function RegionPage() {
  const region = useRouteData<Region>();

  return (
    <Layout title={region.name}>
      {region.textForecast && (
        <p className="content section description">{region.textForecast}</p>
      )}

      {region.forecast.length === 0 && (
        <p className="content section description">{NOT_AVAILABLE}</p>
      )}

      <Tabs className="content section">
        <TabList className="tabs">
          {region.forecast.map((forecast) => {
            return (
              <Tab key={`tab-${forecast.date}`} className="tab">
                {forecast.label}
              </Tab>
            );
          })}
        </TabList>

        <TabPanels>
          {region.forecast.map((forecast) => {
            return (
              <TabPanel key={`panel-${forecast.date}`}>
                <p className="description">{forecast.description}</p>

                <table className="table">
                  <thead>
                    <tr>
                      <th className="heading table-cell">Type</th>
                      <th className="heading table-cell">Spredning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.pollen.map((pollen) => {
                      return (
                        <tr key={pollen.id} className="table-row">
                          <td className="table-cell">{pollen.name}</td>
                          <td className="distribution table-cell">
                            <Distribution dist={pollen.distribution} />
                            {pollen.description}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TabPanel>
            );
          })}
        </TabPanels>
      </Tabs>
    </Layout>
  );
}
