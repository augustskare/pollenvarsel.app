import type { LoaderFunction, LinksFunction } from "remix";
import { useRouteData } from "remix";
import { Link } from "react-router-dom";

import type { Region, RegionPreview } from "../naaf";
import { fetchForecast, findRegion, NOT_AVAILABLE, preview } from "../naaf";
import { USER_REGION } from "../config";

import { Layout } from "../components/layout";
import { Distribution } from "../components/distribution";

import styles from "../styles/index.css";

export let links: LinksFunction = () => {
  return [{ rel: "stylesheet", href: styles }];
};

export let loader: LoaderFunction = async () => {
  const regions = await fetchForecast();
  const featured = findRegion(regions, USER_REGION);
  return {
    featured,
    regions: regions.filter((region) => region !== featured).map(preview),
  };
};

export default function Index() {
  let data = useRouteData<{ regions: RegionPreview[]; featured?: Region }>();

  return (
    <Layout>
      {data.featured && (
        <section className="section">
          <h2 className="heading">Din plassering</h2>

          <div className="featured section content">
            <div className="featured-inner">
              <p className="title-1">{data.featured.name}</p>

              {data.featured.forecast.length === 0 && (
                <p className="description">{NOT_AVAILABLE}</p>
              )}

              <dl className="forcast">
                {(data.featured.forecast[0]?.pollen ?? []).map((pollen) => {
                  return (
                    <div key={pollen.id} className="forcast-item">
                      <Distribution large dist={pollen.distribution} />
                      <div>
                        <dt className="forcast-name">{pollen.name}</dt>
                        <dd className="forcast-desc">{pollen.description}</dd>
                      </div>
                    </div>
                  );
                })}
              </dl>
            </div>

            <Link className="link" to={`/${data.featured.slug}`}>
              Fullstendig varsel for {data.featured.name}
            </Link>
          </div>
        </section>
      )}

      <section className="section">
        <h2 className="heading">Andre steder</h2>

        <ul className="list content">
          {data.regions.map((region) => {
            return (
              <li key={region.id} className="list-item">
                <Link to={region.slug}>{region.name}</Link>
                <p className="description">{region.description}</p>
              </li>
            );
          })}
        </ul>
      </section>
    </Layout>
  );
}
